import { rm } from "node:fs/promises";
import { join } from "node:path";
import { ObjectId } from "mongodb";
import { closeDb, getDb } from "../src/database/mongo-client.ts";

const SEED_EMAIL_PATTERN = /^seed\.doctor\.\d{2}@forcarebook\.test$/;

async function main(): Promise<void> {
  const db = await getDb();

  if (/prod/i.test(db.databaseName)) {
    throw new Error("Refusing to clean a database whose name looks like production.");
  }

  const users = await db
    .collection("user")
    .find({ email: { $regex: SEED_EMAIL_PATTERN } }, { projection: { _id: 1, email: 1 } })
    .toArray();

  const ids = users.map((user) => user._id);
  const objectIds = ids.filter((id): id is ObjectId => id instanceof ObjectId);
  const idStrings = ids.map((id) => (id instanceof ObjectId ? id.toHexString() : String(id)));

  if (ids.length === 0) {
    console.log("No seeded doctors found. Nothing to clean.");
    await closeDb();
    return;
  }

  // Linked application data.
  await db.collection("user_profiles").deleteMany({ _id: { $in: idStrings } });
  await db.collection("doctorProfiles").deleteMany({ _id: { $in: objectIds } });
  await db.collection("doctorSpecialties").deleteMany({ doctorId: { $in: objectIds } });
  await db.collection("clinicMemberships").deleteMany({ userId: { $in: objectIds } });
  await db.collection("doctorAvailability").deleteMany({ doctorId: { $in: objectIds } });

  // Better Auth records (id field type can be string or ObjectId).
  const authIds = [...idStrings, ...objectIds];
  await db.collection("session").deleteMany({ userId: { $in: authIds } });
  await db.collection("account").deleteMany({ userId: { $in: authIds } });
  await db.collection("user").deleteMany({ _id: { $in: ids } });

  // Local credentials for the removed accounts.
  await rm(join(process.cwd(), "seeds", "credentials.local.json"), { force: true });

  console.log(`Removed ${users.length} seeded doctors and their linked records.`);
  console.log("Shared specialty and clinic reference data was left in place.");

  await closeDb();
}

main().catch(async (error: unknown) => {
  console.error("Cleanup failed:", error instanceof Error ? error.message : "unknown error");
  await closeDb().catch(() => undefined);
  process.exit(1);
});
