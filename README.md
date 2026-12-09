# ForCareBook API

Express.js + TypeScript backend for ForCareBook. Current scope: foundation only - no business logic, no database connection, no authentication integration.

## Stack
- Node.js 26 (verified), Express 5, TypeScript
- MongoDB (selected, not connected yet)
- Better Auth (selected, not integrated yet)
- REST with OpenAPI (planned)

## Structure
```
apps/api/
├── src/
│   ├── config/        # env parsing and constants
│   ├── database/      # MongoDB layer (reserved)
│   ├── integrations/  # storage, notifications, future payments
│   ├── jobs/          # background jobs (reserved)
│   ├── lib/           # logger, errors, async helpers
│   ├── middleware/    # request ID, error boundary, 404
│   ├── modules/       # identity, patients, doctors, clinics, directory,
│   │                  # scheduling, booking, notifications, operations, platform
│   ├── routes/        # /api/v1 router aggregation
│   ├── types/         # Express request augmentation
│   ├── app.ts         # Express app factory and export
│   └── server.ts      # HTTP server startup
├── tests/
├── .env.example
├── package.json
├── tsconfig.json
└── tsconfig.build.json
```

## Prerequisites
- Node.js 26 or newer (native TypeScript execution is used for development)
- npm (the repository still uses the existing npm lockfile)

## Setup
```bash
cd apps/api
# dependencies are already installed in this workspace
cp .env.example .env
# fill in values (never commit .env)
npm run dev
```

`.env` is loaded with Node's native `--env-file-if-exists=.env` flag. In production, values come from the hosting platform's environment settings.

## Environment variables

`src/config/env.ts` is the only place that reads `process.env`. It validates on startup and throws a clear `EnvironmentError` listing every problem.

| Variable | Required now | Validation | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No (default `development`) | `development`, `test`, or `production` | Runtime mode |
| `PORT` | No (default `8000`) | Integer 1-65535 | HTTP port |
| `API_BASE_URL` | In production (default in dev/test) | Absolute `http`/`https` URL | The API's own base URL |
| `FRONTEND_URL` | In production (default in dev/test) | Absolute `http`/`https` URL | Allowed frontend origin / links |
| `MONGODB_URI` | No - future | `mongodb://` or `mongodb+srv://` when provided | MongoDB connection (not used yet) |
| `MONGODB_DB_NAME` | No - future; required when `MONGODB_URI` is set | 1-64 letters, numbers, underscores, or hyphens | Database name (not used yet) |
| `BETTER_AUTH_SECRET` | No - future | At least 32 characters when provided | Better Auth signing secret |
| `BETTER_AUTH_URL` | No - future | Absolute `http`/`https` URL when provided | Better Auth base URL |

Other variables in `.env.example` (object storage, notifications, policies, rate limits, observability) are reserved for later stages and are not validated yet.

## Scripts
| Script | Command | Notes |
| --- | --- | --- |
| `npm run dev` | `node --env-file-if-exists=.env --watch src/server.ts` | Native TS watch mode; no `tsx` needed |
| `npm run build` | `tsc -p tsconfig.build.json` | Emits to `dist/` |
| `npm start` | `node --env-file-if-exists=.env dist/server.js` | Requires a build |
| `npm run typecheck` | `tsc --noEmit` | |
| `npm test` | `node --test tests/mongo-client.test.ts` | MongoDB client tests via Node's built-in runner (Vitest is not installed) |

## Health check
- `GET /api/health` -> `200 {"status":"ok"}`
- `GET /` -> service descriptor
- Unknown routes -> problem-details `404`

## Security notes
- Never log `env` directly - it contains secret values. Use `describeEnv()` for a safe summary.
- Never commit `.env`; the root `.gitignore` covers `.env` and `.env.*` while keeping `.env.example`.
- No real credentials belong in this repository or in documentation.

## Known configuration notes
- The documentation describes a pnpm workspace, while this package currently uses npm and `package-lock.json`. This is unresolved and intentionally unchanged here.
- `package.json` still has `"main": "index.js"`, which does not exist; `start` uses `dist/server.js`.
- MongoDB and Better Auth are not connected.

## Related documentation
- `../../docs/12-engineering-standards/project-structure.md`
- `../../docs/12-engineering-standards/environment-configuration.md`
- `../../docs/06-system-architecture/backend-architecture.md`
- `../../docs/08-api-design/api-standards.md`
