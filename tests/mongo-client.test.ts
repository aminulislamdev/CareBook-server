import assert from "node:assert/strict";
import test from "node:test";
import { closeDb, getDb, pingDb } from "../src/database/mongo-client.ts";

// Dependency-free harness until the approved test tooling (Vitest) is installed.
// A live connection test runs only when MONGODB_URI and MONGODB_DB_NAME are set.
const mongoConfigured =
  process.env.MONGODB_URI !== undefined && process.env.MONGODB_DB_NAME !== undefined;

test("getDb rejects with a clear message when MongoDB is not configured", { skip: mongoConfigured }, async () => {
  await assert.rejects(getDb, /MongoDB is not configured/);
});

test("pingDb returns false when MongoDB is not configured", { skip: mongoConfigured }, async () => {
  assert.equal(await pingDb(), false);
});

test("closeDb is idempotent when no connection was opened", async () => {
  await closeDb();
  await closeDb();
});

test("connects, responds to ping, and closes when a database is configured", { skip: !mongoConfigured }, async () => {
  assert.equal(await pingDb(), true);
  await closeDb();
});
