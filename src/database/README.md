# Server Database Layer

- `mongo-client.ts` - one cached `MongoClient` per process, `getDb()`, `pingDb()` readiness check, and idempotent `closeDb()`.

Reserved for later:
- `collections.ts` - typed collection handles.
- `indexes.ts` - unique, compound, and TTL indexes.
- `validators.ts` - `$jsonSchema` validators.

The client connects only when `MONGODB_URI` and `MONGODB_DB_NAME` are configured. No collections or business data are accessed yet.

Reference: `docs/07-database-design/database-design.md`.
