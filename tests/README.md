# Server Tests

Layout:
- `unit/` - pure functions, policies, state transitions.
- `integration/` - Express routes against a real MongoDB replica set.
- `fixtures/` - factories and seeded scenarios.

Tooling: Vitest with Supertest. Integration tests require a MongoDB replica set for transactions.

No tests exist yet because no business logic exists.
