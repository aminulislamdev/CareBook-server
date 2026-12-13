import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ObjectId, type Db } from "mongodb";
import { closeDb, getDb } from "../src/database/mongo-client.ts";
import { getAuth } from "../src/lib/auth.ts";
import { seedClinics } from "./data/clinics.ts";
import { seedDoctors } from "./data/doctors.ts";
import { seedSpecialties } from "./data/specialties.ts";

const CREDENTIALS_PATH = join(process.cwd(), "seeds", "credentials.local.json");
const DAY_MS = 24 * 60 * 60 * 1000;

const TRACKED_COLLECTIONS = [
  "user",
  "user_profiles",
  "doctorProfiles",
  "specialties",
  "doctorSpecialties",
  "clinics",
  "clinicMemberships",
  "doctorAvailability"
] as const;

type SeededCredential = {
  email: string;
  password: string;
};

type CredentialsFile = {
  doctors: SeededCredential[];
  patients: SeededCredential[];
};

async function collectionCounts(db: Db): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};

  for (const name of TRACKED_COLLECTIONS) {
    counts[name] = await db.collection(name).countDocuments();
  }

  return counts;
}

async function readExistingCredentials(): Promise<CredentialsFile> {
  try {
    const raw = await readFile(CREDENTIALS_PATH, "utf8");
    const parsed = JSON.parse(raw) as {
      doctors?: SeededCredential[];
      patients?: SeededCredential[];
    };
    return { doctors: parsed.doctors ?? [], patients: parsed.patients ?? [] };
  } catch {
    return { doctors: [], patients: [] };
  }
}

async function main(): Promise<void> {
  const db = await getDb();

  // Safety guard: never seed a database whose name looks like production.
  if (/prod/i.test(db.databaseName)) {
    throw new Error("Refusing to seed a database whose name looks like production.");
  }

  const auth = await getAuth();
  const now = new Date();
  const before = await collectionCounts(db);

  // 1. Reference data - idempotent upserts by name.
  const specialtyIds = new Map<string, ObjectId>();
  for (const specialty of seedSpecialties) {
    await db.collection("specialties").updateOne(
      { name: specialty.name },
      {
        $set: {
          name: specialty.name,
          slug: specialty.slug,
          description: specialty.description,
          active: true,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    const stored = await db
      .collection("specialties")
      .findOne({ name: specialty.name }, { projection: { _id: 1 } });

    if (stored === null) {
      throw new Error(`Failed to store specialty ${specialty.name}`);
    }

    specialtyIds.set(specialty.name, stored._id as ObjectId);
  }

  const clinicIds = new Map<string, ObjectId>();
  for (const clinic of seedClinics) {
    await db.collection("clinics").updateOne(
      { name: clinic.name },
      {
        $set: {
          name: clinic.name,
          slug: clinic.slug,
          description: null,
          address: clinic.address,
          contact: clinic.contact,
          status: "active",
          verificationStatus: "verified",
          updatedAt: now
        },
        $setOnInsert: {
          createdAt: now,
          createdBy: null,
          verifiedAt: now,
          verifiedBy: null,
          rejectionReason: null,
          revision: 1
        }
      },
      { upsert: true }
    );

    const stored = await db
      .collection("clinics")
      .findOne({ name: clinic.name }, { projection: { _id: 1 } });

    if (stored === null) {
      throw new Error(`Failed to store clinic ${clinic.name}`);
    }

    clinicIds.set(clinic.name, stored._id as ObjectId);
  }

  // 2. Doctors - sign up through Better Auth so credentials/account records are correct.
  const createdCredentials: SeededCredential[] = [];
  let createdPatient: SeededCredential | null = null;
  let created = 0;
  let skipped = 0;
  let availabilityRules = 0;

  for (const doctor of seedDoctors) {
    const label = String(doctor.index).padStart(2, "0");
    const existing = await db
      .collection("user")
      .findOne({ email: doctor.email }, { projection: { _id: 1 } });

    if (existing !== null) {
      console.log(`doctor ${label}: skipped (already exists)`);
      skipped += 1;
      continue;
    }

    const password = randomBytes(24).toString("base64url");
    const signup = await auth.api.signUpEmail({
      body: { name: doctor.name, email: doctor.email, password }
    });

    const userId = signup.user.id;

    if (!/^[a-f0-9]{24}$/i.test(userId)) {
      throw new Error(
        `doctor ${label}: unexpected Better Auth user id format; aborting before linked data is written.`
      );
    }

    const userObjectId = new ObjectId(userId);
    const clinicId = doctor.clinic === null ? null : (clinicIds.get(doctor.clinic) ?? null);

    if (doctor.clinic !== null && clinicId === null) {
      throw new Error(`doctor ${label}: clinic ${doctor.clinic} was not seeded.`);
    }

    // Mirror role/status onto the Better Auth user document because the current
    // public-search query reads them from `user`, while the app model keeps them
    // in `user_profiles`. Seeded users only; the existing user is untouched.
    await db.collection("user").updateOne(
      { _id: userObjectId },
      {
        $set: {
          role: "doctor",
          status: doctor.profileStatus === "active" ? "active" : doctor.profileStatus
        }
      }
    );

    // 3. Linked application profile.
    const profileFields: Record<string, unknown> = {
      role: "doctor",
      status: doctor.profileStatus,
      verificationState: doctor.verificationStatus,
      phone: doctor.phone,
      updatedAt: now
    };

    if (clinicId !== null) {
      profileFields.clinicId = clinicId.toHexString();
    }

    await db.collection("user_profiles").updateOne(
      { _id: userId },
      { $set: profileFields, $setOnInsert: { createdAt: now } },
      { upsert: true }
    );

    // 4. Professional profile.
    const submittedAt = new Date(now.getTime() - 10 * DAY_MS);
    const verifiedAt =
      doctor.verificationStatus === "verified" ? new Date(now.getTime() - 5 * DAY_MS) : null;

    await db.collection("doctorProfiles").updateOne(
      { _id: userObjectId },
      {
        $set: {
          displayName: doctor.name,
          bio: doctor.bio,
          qualifications: doctor.qualifications,
          independentPractice: doctor.independentPractice,
          defaultBookingMode: doctor.bookingMode,
          consultationFeeMinor: doctor.consultationFeeMinor,
          verificationStatus: doctor.verificationStatus,
          verificationSubmittedAt: submittedAt,
          verifiedAt,
          verifiedBy: null,
          rejectionReason: doctor.rejectionReason,
          verificationNotes: null,
          profileImageKey: null,
          updatedAt: now
        },
        $setOnInsert: { createdAt: now, revision: 1 }
      },
      { upsert: true }
    );

    // 5. Specialty links.
    await db.collection("doctorSpecialties").deleteMany({ doctorId: userObjectId });
    await db.collection("doctorSpecialties").insertMany(
      doctor.specialties.map((name, position) => {
        const specialtyId = specialtyIds.get(name);

        if (specialtyId === undefined) {
          throw new Error(`doctor ${label}: missing specialty ${name}`);
        }

        return {
          _id: new ObjectId(),
          doctorId: userObjectId,
          specialtyId,
          isPrimary: position === 0,
          createdAt: now
        };
      })
    );

    // 6. Clinic association (only for clinic doctors).
    if (clinicId !== null) {
      await db.collection("clinicMemberships").updateOne(
        { clinicId, userId: userObjectId },
        {
          $set: { role: "staff", status: "active", updatedAt: now },
          $setOnInsert: { createdAt: now, joinedAt: now, invitedBy: null }
        },
        { upsert: true }
      );
    }

    // 7. Availability: Mon-Sat, 09:00-13:00 and 17:00-21:00, 20-minute slots.
    // Only verified doctors receive availability (7 doctors x 12 rules = 84).
    if (doctor.verificationStatus === "verified") {
      const locationKey =
        clinicId !== null
          ? `clinic:${clinicId.toHexString()}`
          : `independent:${userObjectId.toHexString()}`;

      const rules = [];

      for (let weekday = 1; weekday <= 6; weekday += 1) {
        for (const [startTime, endTime] of [
          ["09:00", "13:00"],
          ["17:00", "21:00"]
        ] as const) {
          rules.push({
            _id: new ObjectId(),
            doctorId: userObjectId,
            locationKey,
            weekday,
            startTime,
            endTime,
            slotDurationMinutes: 20,
            bufferMinutes: 0,
            bookingMode: "inherit",
            timezone: "Asia/Dhaka",
            active: true,
            effectiveFrom: null,
            effectiveTo: null,
            createdBy: userObjectId,
            createdAt: now,
            updatedAt: now
          });
        }
      }

      await db.collection("doctorAvailability").insertMany(rules);
      availabilityRules += rules.length;
    }

    createdCredentials.push({ email: doctor.email, password });
    created += 1;
    console.log(`doctor ${label}: created`);
  }

  // 8. One patient account for patient-side testing.
  const patientEmail = "patient.seed@forcarebook.test";
  const existingPatient = await db
    .collection("user")
    .findOne({ email: patientEmail }, { projection: { _id: 1 } });

  if (existingPatient !== null) {
    console.log("patient: skipped (already exists)");
  } else {
    const password = randomBytes(24).toString("base64url");
    const signup = await auth.api.signUpEmail({
      body: { name: "Seed Patient", email: patientEmail, password }
    });

    const userId = signup.user.id;
    if (!/^[a-f0-9]{24}$/i.test(userId)) {
      throw new Error("patient: unexpected Better Auth user id format; aborting.");
    }

    await db.collection("user_profiles").updateOne(
      { _id: userId },
      {
        $set: {
          role: "patient",
          status: "active",
          verificationState: "not_required",
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    );

    // Mirror role/status for the current public-search query.
    await db.collection("user").updateOne(
      { _id: new ObjectId(userId) },
      { $set: { role: "patient", status: "active" } }
    );

    createdPatient = { email: patientEmail, password };
    console.log("patient: created");
  }

  // 9. Credentials file - local only, gitignored, never printed.
  if (createdCredentials.length > 0 || createdPatient !== null) {
    const existingCredentials = await readExistingCredentials();
    const mergedDoctors = [
      ...existingCredentials.doctors.filter(
        (credential) =>
          !createdCredentials.some((createdCredential) => createdCredential.email === credential.email)
      ),
      ...createdCredentials
    ];
    const mergedPatients = [
      ...existingCredentials.patients.filter(
        (credential) => credential.email !== createdPatient?.email
      ),
      ...(createdPatient === null ? [] : [createdPatient])
    ];

    await mkdir(join(process.cwd(), "seeds"), { recursive: true });
    await writeFile(
      CREDENTIALS_PATH,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          doctors: mergedDoctors,
          patients: mergedPatients
        },
        null,
        2
      ),
      { encoding: "utf8", mode: 0o600 }
    );
  }

  const after = await collectionCounts(db);

  console.log("--- seed summary ---");
  console.log(
    `created: ${created}, skipped: ${skipped}, availability rules inserted: ${availabilityRules}`
  );
  console.log(
    `credentials file: seeds/credentials.local.json (${createdCredentials.length > 0 ? "written" : "unchanged"})`
  );
  console.log("counts before:", JSON.stringify(before));
  console.log("counts after: ", JSON.stringify(after));

  await closeDb();
}

main().catch(async (error: unknown) => {
  console.error("Seed failed:", error instanceof Error ? error.message : "unknown error");
  await closeDb().catch(() => undefined);
  process.exit(1);
});
