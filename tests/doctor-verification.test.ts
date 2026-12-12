import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { ForbiddenError, NotFoundError, UnauthorizedError } from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type { DoctorProfileDocument } from "../src/modules/doctors/doctors.model.ts";
import { getMyVerification } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();

const doctorUser: AuthenticatedUser = {
  id: doctorId.toHexString(),
  role: "doctor",
  status: "active",
  clinicId: null,
  verificationState: "pending"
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
    verificationSubmittedAt: new Date("2026-02-01T00:00:00.000Z"),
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

test("returns the doctor's verification status and documents", async () => {
  const documentId = new ObjectId();

  const result = await getMyVerification(doctorUser, {
    findProfile: async () => createProfile(),
    listDocuments: async () => [
      {
        _id: documentId,
        doctorId,
        fileName: "registration.pdf",
        status: "clean",
        createdAt: new Date("2026-02-01T00:00:00.000Z")
      }
    ]
  });

  assert.equal(result.data.status, "pending");
  assert.equal(result.data.documents.length, 1);
  assert.equal(result.data.documents[0]?.id, documentId.toHexString());
  assert.equal(result.data.documents[0]?.fileName, "registration.pdf");
});

test("returns an empty document list when nothing was uploaded", async () => {
  const result = await getMyVerification(doctorUser, {
    findProfile: async () => createProfile(),
    listDocuments: async () => []
  });

  assert.deepEqual(result.data.documents, []);
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () => getMyVerification({ ...doctorUser, role: "clinic" }),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () => getMyVerification(undefined),
    (error: unknown) => error instanceof UnauthorizedError
  );
});

test("returns not found when the doctor profile does not exist", async () => {
  await assert.rejects(
    () => getMyVerification(doctorUser, { findProfile: async () => null }),
    (error: unknown) => error instanceof NotFoundError
  );
});
