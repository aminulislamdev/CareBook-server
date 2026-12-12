import assert from "node:assert/strict";
import test from "node:test";
import { ObjectId } from "mongodb";
import { ForbiddenError, UnauthorizedError } from "../src/lib/errors.ts";
import type { AuthenticatedUser } from "../src/middleware/authenticate.ts";
import { getMySpecialties } from "../src/modules/doctors/doctors.service.ts";

const doctorId = new ObjectId();
const specialtyId = new ObjectId();

const doctorUser: AuthenticatedUser = {
  id: doctorId.toHexString(),
  role: "doctor",
  status: "active",
  clinicId: null,
  verificationState: "verified"
};

test("returns the doctor's specialties", async () => {
  const result = await getMySpecialties(doctorUser, {
    listSpecialties: async () => [{ specialtyId, name: "Cardiology", isPrimary: true }]
  });

  assert.equal(result.data.length, 1);
  assert.equal(result.data[0]?.specialtyId, specialtyId.toHexString());
  assert.equal(result.data[0]?.name, "Cardiology");
});

test("returns an empty list when the doctor has no specialties", async () => {
  const result = await getMySpecialties(doctorUser, { listSpecialties: async () => [] });
  assert.deepEqual(result.data, []);
});

test("rejects a non-doctor role", async () => {
  await assert.rejects(
    () => getMySpecialties({ ...doctorUser, role: "clinic" }),
    (error: unknown) => error instanceof ForbiddenError
  );
});

test("rejects a missing authenticated user", async () => {
  await assert.rejects(
    () => getMySpecialties(undefined),
    (error: unknown) => error instanceof UnauthorizedError
  );
});
