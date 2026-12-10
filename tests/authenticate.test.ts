import assert from "node:assert/strict";
import test from "node:test";
import { ForbiddenError, UnauthorizedError } from "../src/lib/errors.ts";
import {
  isIdleExpired,
  resolveAuthenticatedUser,
  type SessionReader,
  type SessionView
} from "../src/middleware/authenticate.ts";
import type { UserProfileDocument } from "../src/modules/identity/identity.model.ts";

const now = new Date("2026-12-10T12:00:00.000Z");

function profile(overrides: Partial<UserProfileDocument> = {}): UserProfileDocument {
  return {
    _id: "user_1",
    role: "patient",
    status: "active",
    verificationState: "not_submitted",
    createdAt: now,
    updatedAt: now,
    ...overrides
  };
}

function session(overrides: Partial<SessionView> = {}): SessionView {
  return {
    userId: "user_1",
    updatedAt: new Date(now.getTime() - 5 * 60_000),
    expiresAt: new Date(now.getTime() + 60 * 60_000),
    ...overrides
  };
}

function reader(value: SessionView | null): SessionReader {
  return async () => value;
}

test("valid session returns the authenticated user", async () => {
  const user = await resolveAuthenticatedUser(
    {},
    {
      readSession: reader(session()),
      findProfile: async () => profile(),
      now: () => now
    }
  );

  assert.equal(user.id, "user_1");
  assert.equal(user.role, "patient");
  assert.equal(user.clinicId, null);
});

test("missing session is rejected with 401", async () => {
  await assert.rejects(
    () =>
      resolveAuthenticatedUser(
        {},
        { readSession: reader(null), findProfile: async () => profile(), now: () => now }
      ),
    (error: unknown) => error instanceof UnauthorizedError && error.status === 401
  );
});

test("expired session is rejected with 401", async () => {
  await assert.rejects(
    () =>
      resolveAuthenticatedUser(
        {},
        {
          readSession: reader(session({ expiresAt: new Date(now.getTime() - 1_000) })),
          findProfile: async () => profile(),
          now: () => now
        }
      ),
    (error: unknown) => error instanceof UnauthorizedError && error.status === 401
  );
});

test("idle-expired session is rejected with 401", async () => {
  const stale = session({ updatedAt: new Date(now.getTime() - 31 * 60_000) });

  await assert.rejects(
    () =>
      resolveAuthenticatedUser(
        {},
        { readSession: reader(stale), findProfile: async () => profile(), now: () => now }
      ),
    (error: unknown) => error instanceof UnauthorizedError && error.status === 401
  );

  assert.equal(isIdleExpired("admin", new Date(now.getTime() - 16 * 60_000), now), true);
  assert.equal(isIdleExpired("admin", new Date(now.getTime() - 14 * 60_000), now), false);
});

test("inactive profile is rejected with 403", async () => {
  await assert.rejects(
    () =>
      resolveAuthenticatedUser(
        {},
        {
          readSession: reader(session()),
          findProfile: async () => profile({ status: "suspended" }),
          now: () => now
        }
      ),
    (error: unknown) => error instanceof ForbiddenError && error.status === 403
  );
});

test("unprovisioned profile is rejected with 401", async () => {
  await assert.rejects(
    () =>
      resolveAuthenticatedUser(
        {},
        { readSession: reader(session()), findProfile: async () => null, now: () => now }
      ),
    (error: unknown) => error instanceof UnauthorizedError && error.status === 401
  );
});
