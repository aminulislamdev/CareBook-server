# Server Modules

One folder per business capability. Each module follows the same contract:

```
<module>/
├── routes.ts        # Express router (entry point)
├── controller.ts    # HTTP mapping
├── service.ts       # business rules and transactions
├── repository.ts    # MongoDB access
├── policies.ts      # authorization predicates
├── schemas.ts       # Zod request/response schemas
├── types.ts         # domain and DTO types
└── __tests__/
```

Only `routes.ts` exists now. The remaining files are added as each feature is implemented.

## Boundary rules
- A module may import another module's public service or types, never its repository or internals.
- No module imports another module's database collections directly.
- Controllers contain no business logic.
- Cross-module side effects go through domain events.

## Modules
`auth`, `patients`, `doctors`, `clinics`, `specialties`, `discovery`, `availability`, `appointments`, `notifications`, `admin`, and `reviews` (future).

Reference: `docs/06-system-architecture/backend-architecture.md`.
