import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError
} from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type {
  DoctorProfileDocument,
  VerificationSubmissionRepository,
  VerificationSubmissionResult
} from "../src/modules/doctors/doctors.model.ts";
import { submitMyVerification } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();

const doctorUser: AuthenticatedUser = {
  id: doctorId.toHexString(),
  role: "doctor",
  status: "active",
  clinicId: null,
  verificationState: "rejected"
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

function createRepository(result: VerificationSubmissionResult): VerificationSubmissionRepository {
  return { submit: async () => result };
}

const documentId = new ObjectId();
const listDocuments = async () => [
  {
    _id: documentId,
    doctorId,
    fileName: "registration.pdf",
    status: "clean",
    createdAt: new Date("2026-02-01T00:00:00.000Z")
  }
];

test("submits verification and returns the pending status", async () => {
  const result = await submitMyVerification(
    doctorUser,
    { documentIds: [documentId.toHexString()], notes: "Please review" },
    createRepository({ status: "submitted", profile: createProfile() }),
    listDocuments
  );

  assert.equal(result.data.status, "pending");
  assert.equal(result.data.documents.length, 1);
  assert.equal(result.data.documents[0]?.fileName, "registration.pdf");
});

test("rejects a submission while verification is in progress", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        doctorUser,
        { documentIds: [documentId.toHexString()] },
        createRepository({ status: "conflict", currentStatus: "pending" })
      ),
    (error: unknown) =>
      error instanceof ConflictError && error.code === "VERIFICATION_ALREADY_IN_PROGRESS"
  );
});

test("rejects documents that are not clean or not owned", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        doctorUser,
        { documentIds: [documentId.toHexString()] },
        createRepository({ status: "invalid_documents" })
      ),
    (error: unknown) =>
      error instanceof AppError &&
      error.status === 422 &&
      error.code === "VERIFICATION_DOCUMENTS_INVALID"
  );
});

test("rejects a missing doctor profile", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        doctorUser,
        { documentIds: [documentId.toHexString()] },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof NotFoundError
  );
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        { ...doctorUser, role: "clinic" },
        { documentIds: [documentId.toHexString()] },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        undefined,
        { documentIds: [documentId.toHexString()] },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof UnauthorizedError
  );
});

test("rejects an empty document list", async () => {
  await assert.rejects(
    () =>
      submitMyVerification(
        doctorUser,
        { documentIds: [] },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("rejects duplicate document ids", async () => {
  const id = documentId.toHexString();

  await assert.rejects(
    () =>
      submitMyVerification(
        doctorUser,
        { documentIds: [id, id] },
        createRepository({ status: "not_found" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});
