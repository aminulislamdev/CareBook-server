import { getDb } from "./mongo-client.ts";

/**
 * Creates indexes that must exist in every environment.
 * Safe to run repeatedly: MongoDB ignores identical existing indexes.
 */
export async function ensureDatabaseIndexes(): Promise<void> {
  const db = await getDb();

  // Idempotency records expire after 24h (expiresAt is set by the booking service).
  await db.collection("idempotencyKeys").createIndex(
    { expiresAt: 1 },
    { name: "idempotency_expiry_ttl", expireAfterSeconds: 0 }
  );
}
