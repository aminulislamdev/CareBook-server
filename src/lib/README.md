# Server Library

Implemented:
- `errors.ts` - `AppError` and common subclasses with stable codes.
- `async-handler.ts` - forwards rejected promises to Express.
- `logger.ts` - minimal dependency-free structured logger.

Planned:
- `outbox.ts` - transactional outbox helper.
- `clock.ts` - injectable clock for expiry tests.
