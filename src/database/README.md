# Server Database Layer

Reserved for the MongoDB data layer:

- `mongo-client.ts` - a single reusable client (serverless-safe).
- `collections.ts` - typed collection handles.
- `indexes.ts` - unique, compound, and TTL indexes.
- `validators.ts` - `$jsonSchema` validators.

No files are created yet because the MongoDB driver is not installed. Placeholder modules that import a missing package would break `tsc`.

Reference: `docs/07-database-design/database-design.md`.
