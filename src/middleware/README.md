# Server Middleware

Implemented:
- `request-id.ts` - correlation ID from `X-Request-Id` or generated.
- `error-handler.ts` - single problem-details error boundary.
- `not-found.ts` - final 404 response in the same error contract.

Planned (not created; each needs an approved dependency/decision):
- `authenticate.ts` - Better Auth session validation.
- `authorize.ts` - role and resource policy checks.
- `clinic-scope.ts` - clinic membership scoping.
- `validate.ts` - request validation.

Do not add a pass-through auth placeholder: it could be mistaken for real protection.
