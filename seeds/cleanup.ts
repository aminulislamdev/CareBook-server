import { rm } from "node:fs/promises";
import { join } from "node:path";
import { ObjectId } from "mongodb";
import { closeDb, getDb } from "../src/database/mongo-client.ts";

const SEED_EMAIL_PATTERN = /^(seed\.doctor\.\d{2}|patient\.seed)@forcarebook\.test$/;
const removeAccounts = process.argv.includes("--accounts");

function toObjectIds(ids: unknown[]): ObjectId[] {
  return ids.flatMap((id) => {
    if (id instanceof ObjectId) {
      return [id];
    }
    if (typeof id === "string" && /^[a-f0-9]{24}$/i.test(id)) {
      return [new ObjectId(id)];
    }
    return [];
  });
}

async function main(): Promise<void> {
  const db = await getDb();

  if (/prod/i.test(db.databaseName)) {
    throw new Error("Refusing to clean a database whose name looks like production.");
  }

  const seedUsers = await db
    .collection("user")
    .find({ email: { $regex: SEED_EMAIL_PATTERN } }, { projection: { _id: 1, email: 1 } })
    .toArray();

  const seedUserIds = seedUsers.map((user) => user._id);
  const seedObjectIds = toObjectIds(seedUserIds);

  const patientObjectIds = toObjectIds(
    seedUsers
      .filter((user) => String(user.email).startsWith("patient.seed@"))
      .map((user) => user._id)
  );

  // 1. Booking artifacts for seeded patients/doctors.
  const appointments = await db
    .collection("appointments")
    .find(
      {
        $or: [
          { patientId: { $in: seedObjectIds } },
          { doctorId: { $in: seedObjectIds } }
        ]
      },
      { projection: { _id: 1, slotKey: 1 } }
    )
    .toArray();

  const appointmentIds = appointments.map((appointment) => appointment._id);
  const slotKeys = appointments.flatMap((appointment) =>
    typeof appointment.slotKey === "string" ? [appointment.slotKey] : []
  );

  const reservations = await db.collection("slotReservations").deleteMany({
    $or: [
      { appointmentId: { $in: appointmentIds } },
      { _id: { $in: slotKeys } },
      { doctorId: { $in: seedObjectIds } }
    ]
  });

  const deletedAppointments = await db
    .collection("appointments")
    .deleteMany({ _id: { $in: appointmentIds } });

  const idempotency = await db
    .collection("idempotencyKeys")
    .deleteMany({ patientId: { $in: patientObjectIds } });

  console.log(`Seeded users found: ${seedUsers.length}`);
  console.log(`Appointments deleted: ${deletedAppointments.deletedCount}`);
  console.log(`Slot reservations deleted: ${reservations.deletedCount}`);
  console.log(`Idempotency records deleted: ${idempotency.deletedCount}`);
  console.log("Reference counters were left unchanged (the global sequence is not reset).");

  // 2. Optional full account rollback (old behaviour).
  if (removeAccounts) {
    const idStrings = seedUserIds.map((id) =>
      id instanceof ObjectId ? id.toHexString() : String(id)
    );
    const authIds = [...idStrings, ...seedObjectIds];

    await db.collection("user_profiles").deleteMany({ _id: { $in: idStrings } });
    await db.collection("doctorProfiles").deleteMany({ _id: { $in: seedObjectIds } });
    await db.collection("doctorSpecialties").deleteMany({ doctorId: { $in: seedObjectIds } });
    await db.collection("clinicMemberships").deleteMany({ userId: { $in: seedObjectIds } });
    await db.collection("doctorAvailability").deleteMany({ doctorId: { $in: seedObjectIds } });
    await db.collection("session").deleteMany({ userId: { $in: authIds } });
    await db.collection("account").deleteMany({ userId: { $in: authIds } });
    await db.collection("user").deleteMany({ _id: { $in: seedUserIds } });
    await rm(join(process.cwd(), "seeds", "credentials.local.json"), { force: true });

    console.log("Seeded accounts and local credentials were removed (--accounts).");
  } else {
    console.log(
      "Accounts, profiles, specialties, clinics and credentials were preserved. Use --accounts for a full rollback."
    );
  }

  await closeDb();
}

main().catch(async (error: unknown) => {
  console.error("Cleanup failed:", error instanceof Error ? error.message : "unknown error");
  await closeDb().catch(() => undefined);
  process.exit(1);
});
