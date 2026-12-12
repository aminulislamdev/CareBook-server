import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import {
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError
} from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import type {
  DoctorSpecialtyUpdateRepository,
  SpecialtyUpdateResult
} from "../src/modules/doctors/doctors.model.ts";
import { replaceMySpecialties } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();
const cardiologyId = new ObjectId();
const medicineId = new ObjectId();

const doctorUser: AuthenticatedUser = {
  id: doctorId.toHexString(),
  role: "doctor",
  status: "active",
  clinicId: null,
  verificationState: "verified"
};

function createRepository(result: SpecialtyUpdateResult): DoctorSpecialtyUpdateRepository {
  return { replaceSpecialties: async () => result };
}

test("replaces specialties and returns the new set", async () => {
  const result = await replaceMySpecialties(
    doctorUser,
    { specialtyIds: [cardiologyId.toHexString(), medicineId.toHexString()] },
    createRepository({
      status: "updated",
      specialties: [
        { specialtyId: cardiologyId, name: "Cardiology", isPrimary: true },
        { specialtyId: medicineId, name: "Medicine", isPrimary: false }
      ]
    })
  );

  assert.equal(result.data.length, 2);
  assert.equal(result.data[0]?.name, "Cardiology");
});

test("rejects an unknown or inactive specialty", async () => {
  await assert.rejects(
    () =>
      replaceMySpecialties(
        doctorUser,
        { specialtyIds: [cardiologyId.toHexString()] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof NotFoundError
  );
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () =>
      replaceMySpecialties(
        { ...doctorUser, role: "clinic" },
        { specialtyIds: [cardiologyId.toHexString()] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () =>
      replaceMySpecialties(
        undefined,
        { specialtyIds: [cardiologyId.toHexString()] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof UnauthorizedError
  );
});

test("rejects an empty specialty list", async () => {
  await assert.rejects(
    () =>
      replaceMySpecialties(
        doctorUser,
        { specialtyIds: [] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("rejects duplicate specialty ids", async () => {
  const id = cardiologyId.toHexString();

  await assert.rejects(
    () =>
      replaceMySpecialties(
        doctorUser,
        { specialtyIds: [id, id] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});

test("rejects an invalid specialty id", async () => {
  await assert.rejects(
    () =>
      replaceMySpecialties(
        doctorUser,
        { specialtyIds: ["not-an-id"] },
        createRepository({ status: "unknown_specialty" })
      ),
    (error: unknown) => error instanceof ValidationError
  );
});
