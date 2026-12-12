import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError
} from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type {
  DoctorProfileDocument,
  DoctorUpdateRepository,
  DoctorUpdateResult
} from "../src/modules/doctors/doctors.model.ts";
import { updateMyDoctorProfile } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();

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
    verificationStatus: "verified",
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

function createRepository(result: DoctorUpdateResult): DoctorUpdateRepository {
  return { updateProfile: async () => result };
}

test("updates the doctor's own profile and returns the new revision", async () => {
  const result = await updateMyDoctorProfile(
    doctorUser,
    { displayName: "Dr. New Name", revision: 1 },
    createRepository({
      status: "updated",
      profile: createProfile({
        displayName: "Dr. New Name",
        revision: 2,
        verificationStatus: "rejected",
        rejectionReason: "Document unreadable"
      })
    })
  );

  assert.equal(result.data.displayName, "Dr. New Name");
  assert.equal(result.data.revision, 2);
  assert.equal(result.data.rejectionReason, "Document unreadable");
  assert.equal(result.data.createdAt, "2026-01-01T00:00:00.000Z");
  assert.equal(result.data.updatedAt, "2026-01-01T00:00:00.000Z");
});

test("rejects a stale revision with REVISION_CONFLICT", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        doctorUser,
        { bio: "Updated bio", revision: 1 },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof ConflictError && error.code === "REVISION_CONFLICT"
  );
});

test("rejects a missing doctor profile", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        doctorUser,
        { bio: "Updated bio", revision: 1 },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof NotFoundError
  );
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        { ...doctorUser, role: "patient" },
        { bio: "Updated bio", revision: 1 },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        undefined,
        { bio: "Updated bio", revision: 1 },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof UnauthorizedError
  );
});

test("rejects a missing revision", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        doctorUser,
        { bio: "Updated bio" },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("rejects unknown fields", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        doctorUser,
        { role: "admin", revision: 1 },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("rejects an invalid booking mode", async () => {
  await assert.rejects(
    () =>
      updateMyDoctorProfile(
        doctorUser,
        { defaultBookingMode: "sometimes", revision: 1 },
        createRepository({ status: "conflict" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});
