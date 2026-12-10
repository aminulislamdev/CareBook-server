import assert from "node:assert/strict";
import test from "node:test";
import type { UserProfileDocument } from "../src/modules/identity/identity.model.ts";
import {
  getCurrentUserProfile,
  isIdleExpired,
  type SessionReader
} from "../src/modules/identity/identity.service.ts";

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

const validSession: SessionReader = async () => ({
  userId: "user_1",
  updatedAt: new Date(now.getTime() - 5 * 60_000)
});

test("returns the linked profile for a valid session", async () => {
  const result = await getCurrentUserProfile(
    {},
    { readSession: validSession, findProfile: async () => profile(), now: () => now }
  );

  assert.equal(result.data.id, "user_1");
  assert.equal(result.data.role, "patient");
  assert.equal(result.data.clinicId, null);
  assert.equal(result.data.verificationState, "not_submitted");
});

test("rejects a missing session", async () => {
  await assert.rejects(
    () =>
      getCurrentUserProfile(
        {},
        { readSession: async () => null, findProfile: async () => profile(), now: () => now }
      ),
    /Sign in to continue/
  );
});

test("rejects an idle-expired patient session", async () => {
  const stale: SessionReader = async () => ({
    userId: "user_1",
    updatedAt: new Date(now.getTime() - 31 * 60_000)
  });

  await assert.rejects(
    () =>
      getCurrentUserProfile(
        {},
        { readSession: stale, findProfile: async () => profile(), now: () => now }
      ),
    /session has expired/
  );
});

test("applies the shorter admin idle limit", async () => {
  const sixteenMinutes: SessionReader = async () => ({
    userId: "user_1",
    updatedAt: new Date(now.getTime() - 16 * 60_000)
  });

  await assert.rejects(
    () =>
      getCurrentUserProfile(
        {},
        {
          readSession: sixteenMinutes,
          findProfile: async () => profile({ role: "admin" }),
          now: () => now
        }
      ),
    /session has expired/
  );

  assert.equal(isIdleExpired("admin", new Date(now.getTime() - 14 * 60_000), now), false);
});

test("rejects an unprovisioned profile", async () => {
  await assert.rejects(
    () =>
      getCurrentUserProfile(
        {},
        { readSession: validSession, findProfile: async () => null, now: () => now }
      ),
    /not provisioned/
  );
});

test("rejects a suspended profile", async () => {
  await assert.rejects(
    () =>
      getCurrentUserProfile(
        {},
        {
          readSession: validSession,
          findProfile: async () => profile({ status: "suspended" }),
          now: () => now
        }
      ),
    /not active/
  );
});
