# Backend Development Workflow

This file contains the permanent development instructions for this backend project.

IMPORTANT: Every AI coding session MUST read this file before performing any development task.

The developer will control the workflow by sending only:

- `next` — Review, commit the previous completed API, and start the next API.
- `status` — Show current development progress.
- `review` — Review the current implementation without starting another API.
- `fix` — Fix identified issues in the current API.

Do not ask the developer to repeat these instructions.

---

## 1. Architecture Rules

Every module must follow exactly four primary files:

- `[module].model.ts`
- `[module].service.ts`
- `[module].controller.ts`
- `[module].routes.ts`

Responsibilities:

**Model:** Database access, document types and collection-related operations.

**Service:** Business logic and database operations.

**Controller:** HTTP request and response handling.

**Routes:** Endpoint definitions and middleware integration.

Do not introduce additional architectural layers without approval.

## 2. API Development Order

Develop one API at a time.

Default CRUD order:

1. GET
2. POST
3. UPDATE
4. DELETE

Follow the API requirements and documentation for the actual endpoints.

Do not implement multiple APIs in one task.

## 3. Single API Development Cycle

For every API:

1. Read relevant documentation.
2. Inspect existing module files.
3. Understand the API contract.
4. Identify required changes.
5. Implement only the current API.
6. Review all modified files.
7. Run appropriate tests and typechecks.
8. Fix implementation problems.
9. Report the completed API.
10. Wait for the developer's `next` command.

Never automatically start another API.

## 4. NEXT Command Workflow

When the developer sends `next`, perform these steps in order:

**Step A — Previous API Verification**
- Check the previous API implementation.
- Verify its tests and typecheck.
- Review the previous changes.
- Check whether any unresolved issues remain.

**Step B — Git Commit**
- Inspect `git status` and `git diff`.
- Identify files changed by the previous API task.
- Commit only the previous task's verified changes.
- Never include unrelated user changes.
- Never use `git add .` or `git add -A`.
- Use explicit file paths.
- Follow Conventional Commits.

Example:
`feat(patients): implement get patient profile API`

If verification fails, do not commit or proceed. Report the issue.

If there are no changes to commit, report that and continue only if the previous API is verified.

**Step C — Progress Tracking**
- Update the development progress in this file.
- Record the completed API and commit hash when available.
- Record the next API to implement.
- Preserve the development history.

**Step D — Next API**
- Identify the next API from the approved API documentation.
- Inspect its requirements.
- Implement only that API.
- Follow the complete single API development cycle.
- Stop and wait for the next `next` command.

IMPORTANT: A `next` command authorizes committing the previous verified task and beginning the next API. It does not authorize committing incomplete or unverified work.

## 5. Code Quality Rules

- TypeScript strict typing.
- No unnecessary code.
- No duplicate business logic.
- Reuse existing utilities and middleware.
- Proper validation and error handling.
- Consistent API response format.
- Secure database operations.
- Proper authentication and authorization.
- Follow existing project conventions.
- Do not expose environment secrets.

## 6. Testing Requirements

For every API, perform appropriate checks:

- TypeScript typecheck.
- Build verification where applicable.
- API integration tests.
- Input validation tests.
- Error handling tests.
- Authentication and authorization tests where required.
- Database operation verification.

Never report an untested API as fully verified.

## 7. Documentation Rules

Before implementation, inspect the relevant documentation.

After completing each API:
- Update API implementation status.
- Keep documentation consistent with actual code.
- Record known limitations.
- Do not create duplicate documentation.

## 8. Git Rules

- One API task per commit.
- Use Conventional Commit messages.
- Never commit secrets or environment files.
- Never overwrite unrelated changes.
- Never rewrite existing commit history.
- Verify the repository root before committing.
- Do not commit unfinished implementation.

## 9. Persistent Progress Tracker

Maintain the following section in this file.

### Open Incidents

- `src/database/mongo-client.ts` was changed outside this workflow to read `process.env.MONGODB_URI` / `MONGODB_DB_NAME` directly instead of the validated `env` module. `dotenv` was also added to `package.json` / `package-lock.json` but is not imported anywhere.
- **Status:** Open - reported, not committed, not reverted. The external files are stashed as `stash@{0}` ("external dotenv changes - not mine") and await the owner's decision. **Do not commit them.**

### Working Mode

- **Frontend-first mode:** APIs built on demand; pause, implement one endpoint, commit, resume frontend.

### Current Development Status

- **Current module:** Doctor module
- **Last completed API:** `GET /api/v1/specialties`, `GET /api/v1/specialties/{slug}`, `GET /api/v1/clinics`, `GET /api/v1/clinics/{slug}`, `GET /api/v1/doctors/{doctorId}`, `GET /api/v1/doctors`, `GET /api/v1/doctors/{doctorId}/availability`, `GET /api/v1/auth/me`, `PATCH /api/v1/doctors/me`, `GET /api/v1/doctors/me`, `GET /api/v1/doctors/me/specialties`, `PUT /api/v1/doctors/me/specialties`, `GET /api/v1/doctors/me/verification`, `POST /api/v1/doctors/me/verification`
- **Last commit:** `3cbf161 fix(doctors): include rejection reason and timestamps in profile DTO`
- **Current API:** None
- **Next API:** `POST /api/v1/doctors/me/verification/upload-url` - **BLOCKED** on `UD-04` (file storage provider)
- **Overall module progress:** 14 of 74 documented endpoints implemented and committed
- **Pending issues:** T3 authorize/clinicScope, 63 protected endpoints, `user_profiles.phone` implementation, Next.js client initialization, approved test tooling (Vitest), doctor verification/upload APIs blocked by storage

### API Completion Checklist

| API | Implementation | Review | Testing | Commit |
|---|---|---|---|---|
| GET | Public GETs + `/auth/me` complete | Latest commit pending review | Passing - 34 pass, 1 skipped | 8 committed |
| POST | Pending | Pending | Pending | Pending |
| UPDATE | Pending | Pending | Pending | Pending |
| DELETE | Pending | Pending | Pending | Pending |

Update this table based on actual implementation.

Never mark an API complete without verification.

## 10. Final Rule

The developer controls the development sequence.

Do not move ahead without `next`.

Every task must remain small, isolated, reviewable, testable, and maintainable.

Your priority is code quality and correctness, not development speed.

---

## 11. Auth Integration Plan

**Status:** T1 and T2 implemented and committed - identity decision recorded.

### Recorded decisions

| ID | Decision |
| --- | --- |
| `UR-AUTH-01` | **Phone is required** and is the user-facing identifier. **Email is a technical identifier only** - not user-facing, not returned from `/auth/me`, and not used for marketing. |
| `UD-03` | A linked `user_profiles` document keyed by the Better Auth user ID. Fields: `role` (`patient` \| `doctor` \| `clinic` \| `admin`), `status`, `clinicId` (optional), `verificationState`. |
| `UR-SEC-01` | Session idle timeout: **30 minutes for patients**, **15 minutes for admin and clinic** users. **Absolute lifetime: 12 hours.** Sliding refresh. |

### Identity decision - Path A

- Email is a technical identifier only: not shown to users, not returned from `/auth/me`, and never used for marketing.
- Phone lives in `user_profiles.phone`: **required, unique, and verified by the clinic at booking**.
- Follow-up: phone-OTP login is an **additive Better Auth plugin** once `UR-NOT-01` (SMS provider) is resolved. **No schema migration is required.**
- **ASSUMPTIONS pending approval:** doctor idle timeout is 30 minutes (UR-SEC-01 does not specify it), and session `updateAge` is 5 minutes.

### Task split

| ID | Task | Depends on |
| --- | --- | --- |
| T1 | Auth configuration + `GET /auth/me` | MongoDB client, Better Auth configuration |
| T2 | `authenticate` middleware + tests | T1 |
| T3 | `authorize(role)` + `clinicScope` + tests | T2 |
| T4 | First protected API: `GET /auth/me`, then `POST /admin/users` | T3 |

### Blockers

- **63 protected endpoints** wait on T1-T3.

### Known issue - shutdown index race

- Better Auth's MongoDB adapter creates field-level indexes fire-and-forget (verified in `@better-auth/mongo-adapter` 1.7.30); it exposes no index-readiness promise.
- Closing the Mongo client immediately during shutdown can therefore log `MongoClientClosedError` for pending index builds.
- **Impact:** noisy shutdown logs only; no data corruption. Indexes are retried on the next application start.
- **TODO:** revisit if Better Auth exposes an initialization/readiness promise, or move index creation to an explicit migration script.
