# Server Configuration

Environment parsing and application constants.

## Files
- `env.ts` - the only place `process.env` is read. Add validated variables here as features are approved.

## Pending
- `database.ts` - MongoDB configuration (pending the approved driver).
- `constants.ts` - shared server constants (pagination bounds, policy keys).

See `docs/12-engineering-standards/environment-configuration.md`.
