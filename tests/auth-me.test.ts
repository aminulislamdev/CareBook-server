import assert from "node:assert/strict";
import test from "node:test";
import { UnauthorizedError } from "../src/lib/errors.ts";
import { toUserProfileDto } from "../src/modules/identity/identity.service.ts";

test("maps the authenticated user to the /auth/me DTO without email", () => {
  const dto = toUserProfileDto({
    id: "user_1",
    role: "doctor",
    status: "active",
    clinicId: "clinic_1",
    verificationState: "verified"
  });

  assert.deepEqual(dto, {
    id: "user_1",
    role: "doctor",
    status: "active",
    clinicId: "clinic_1",
    verificationState: "verified"
  });
  assert.equal("email" in dto, false);
});

test("rejects when no authenticated user is present", () => {
  assert.throws(
    () => toUserProfileDto(undefined),
    (error: unknown) => error instanceof UnauthorizedError && error.status === 401
  );
});
