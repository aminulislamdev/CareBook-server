import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type { DoctorProfileDocument } from "../src/modules/doctors/doctors.model.ts";
import { getMyDoctorProfile } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();
const specialtyId = new ObjectId();

const doctorUser: AuthenticatedUser = {
  id: doctorId.toHexString(),
  role: "doctor",
  status: "active",
  clinicId: null,
  verificationState: "verified"
};

function createProfile(overrides: Partial<DoctorProfileDocument> = {}): DoctorProfileDocument {
  return {
    _id: doctorId,
    displayName: "Dr. Nusrat Rahman",
    bio: null,
    qualifications: [],
    independentPractice: null,
    defaultBookingMode: "approval",
    consultationFeeMinor: null,
    verificationStatus: "pending",
    verificationSubmittedAt: null,
    verifiedAt: null,
    verifiedBy: null,
    rejectionReason: null,
    verificationNotes: null,
    profileImageKey: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    revision: 1,
    ...overrides
  };
}

test("returns the doctor's own profile with specialties", async () => {
  const result = await getMyDoctorProfile(doctorUser, {
    findProfile: async () => createProfile(),
    listSpecialties: async () => [{ specialtyId, name: "Cardiology", isPrimary: true }]
  });

  assert.equal(result.data.id, doctorId.toHexString());
  assert.equal(result.data.verificationStatus, "pending");
  assert.equal(result.data.specialties[0]?.name, "Cardiology");
  assert.equal(result.data.createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal(result.data.updatedAt, "2026-01-01T00:00:00.000Z");
});

test("includes rejectionReason only when verification was rejected", async () => {
  const rejected = await getMyDoctorProfile(doctorUser, {
    findProfile: async () =>
      createProfile({
        verificationStatus: "rejected",
        rejectionReason: "Document unreadable"
      }),
    listSpecialties: async () => []
  });

  assert.equal(rejected.data.rejectionReason, "Document unreadable");

  const pending = await getMyDoctorProfile(doctorUser, {
    findProfile: async () => createProfile({ verificationStatus: "pending" }),
    listSpecialties: async () => []
  });

  assert.equal("rejectionReason" in pending.data, false);
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () => getMyDoctorProfile({ ...doctorUser, role: "patient" }),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () => getMyDoctorProfile(undefined),
    (error: unknown) => error instanceof UnauthorizedError
  );
});

test("returns not found when the doctor profile does not exist", async () => {
  await assert.rejects(
    () => getMyDoctorProfile(doctorUser, { findProfile: async () => null }),
    (error: unknown) => error instanceof NotFoundError
  );
});
