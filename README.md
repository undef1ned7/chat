# Relay Chat

Relay Chat is being rebuilt from a small WebSocket prototype into a TypeScript monorepo. The current implementation covers **Sprint 1: Authentication**, based on [specification 1.2](relay-chat-TZ-v1.2.md). Foundation PR #1 is merged. Authentication is prepared for independent review; private conversations and message delivery are later work.

## Current implementation

- React/Vite application with Russian and English, light/dark/system themes, routing, an error boundary, accessible controls and persistent nonsecret appearance/language preferences.
- NestJS API with validated configuration, Pino request IDs, CORS, Helmet, explicit response envelopes, safe domain errors and development OpenAPI.
- Real registration/login, email verification/recovery, Argon2id, memory-only access JWTs, rotating HttpOnly refresh cookies, protected routes and HTTP session revocation.
- Profile/settings and session management in RU/EN, responsive authentication forms, CSRF/Origin checks and PostgreSQL auth limits.
- PostgreSQL/Prisma infrastructure and real dependency checks at `/health/ready`.
- Shared Zod contracts, unit/integration tests, Playwright smoke tests and GitHub Actions configuration.
- Docker Compose with PostgreSQL, a migration job, API, local Mailpit and an unprivileged Nginx frontend.

See [actual verification status](docs/PROGRESS.md) for checks and limitations. A workflow file does not mean a remote CI run has passed.

## Requirements

Node.js **24.21.0**, pnpm **10.32.1**, TypeScript **6.0.3**, Docker with Compose and a running daemon. Use `.nvmrc` with your Node version manager. Enable Corepack with `corepack enable`; `corepack pnpm --version` must resolve the pinned package manager. If the system binary directory is not writable, enable shims in a user-owned directory already in PATH, for example `corepack enable --install-directory "$HOME/.npm-global/bin" pnpm`. If Corepack is unavailable, install `pnpm@10.32.1` explicitly.

## Local development

From the repository root:

```bash
cp .env.example .env
```

Set `POSTGRES_PASSWORD` to a random local password, and set `DATABASE_URL` to `postgresql://relay:YOUR_URL_ENCODED_PASSWORD@localhost:5433/relay`. For integration tests, explicitly set `TEST_DATABASE_URL` to a separate existing local database ending in `_test`, for example the same local server with database name `relay_test`. Never copy a production connection into this variable. Hexadecimal passwords need no URL escaping. Set `JWT_ACCESS_SECRET` to at least 32 random characters, e.g. generate with `openssl rand -hex 32`. Never commit `.env`. Existing PostgreSQL volumes retain their original credentials; changing `.env` does not change an existing database password.

```bash
pnpm install --frozen-lockfile
pnpm db:generate
docker compose up -d --wait postgres mailpit
pnpm db:migrate:deploy
pnpm dev
```

Open <http://localhost:5173>. The API listens on port 3000. Vite proxies `/api` and `/health` to the API, keeping browser requests on one origin. Local PostgreSQL is bound only to loopback port 5433. Stop development with Ctrl+C; stop infrastructure with `docker compose stop`.

## Docker application

After configuring `.env`:

```bash
docker compose up --build -d --wait
```

Open <http://localhost:8080>. The migration service must complete before the API starts; the API must be ready before Nginx starts. Only Nginx and loopback PostgreSQL are published. The containers use `postgres:5432` internally; the host uses `localhost:5433`. Compose constructs its container database URL from `POSTGRES_*`.

```bash
docker compose ps -a
curl --fail http://localhost:8080/health/live
curl --fail http://localhost:8080/health/ready
docker compose stop
```

PostgreSQL data is persistent. Do not use `down --volumes` unless you intend to delete local data. This is a local HTTP configuration, not a production TLS deployment. Mailpit provides local SMTP on loopback port 1025 and its inbox at http://localhost:8025. Redis, S3 and antivirus remain outside Sprint 1.

## Commands and checks

| Command                                   | Purpose / prerequisite                                                                                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                                | Generate Prisma first; build contracts/API and watch contracts, API and web                                                                                          |
| `pnpm build`                              | Generate Prisma, build contracts, API and web; no live database required                                                                                             |
| `pnpm lint` / `pnpm lint:fix`             | ESLint for active workspace                                                                                                                                          |
| `pnpm format` / `pnpm format:check`       | Format/check active code and documentation                                                                                                                           |
| `pnpm typecheck`                          | Generate Prisma, build contracts and check workspace TypeScript                                                                                                      |
| `pnpm test`                               | Unit tests followed by isolated real PostgreSQL integration tests; requires `NODE_ENV=test`                                                                          |
| `pnpm test:unit`                          | Vitest for web/contracts, Jest for API                                                                                                                               |
| `pnpm test:integration`                   | Requires `NODE_ENV=test`, explicit `TEST_DATABASE_URL` and CREATEDB permission; creates/migrates/cleans a run-owned database                                         |
| `pnpm test:e2e`                           | Requires `pnpm build` and `pnpm exec playwright install chromium`, PostgreSQL/Mailpit and explicit TEST_DATABASE_URL; starts real API and preview in an isolated run |
| `pnpm db:generate`                        | Generate Prisma client; requires a valid DATABASE_URL but no connection                                                                                              |
| `pnpm db:migrate --name descriptive_name` | Create/apply development migration; requires PostgreSQL and shadow database privileges                                                                               |
| `pnpm db:migrate:deploy`                  | Apply committed migrations to the configured database                                                                                                                |

Prisma reads root `.env`; exported environment variables take precedence. Integration tests do not skip when PostgreSQL is unavailable. Do not point future mutation tests at a production database. The initial migration creates the application `relay` schema; the additive Authentication migration creates users, settings, sessions, hashed token generations, one-time tokens and rate counters.

Integration tests refuse to start unless `NODE_ENV=test` and an explicit `TEST_DATABASE_URL` is configured. The test URL must use PostgreSQL on loopback, target a database ending in `_test`, have no query parameters, and differ from the application database. There is no fallback from `DATABASE_URL`. Remote test database hosts are deliberately unsupported by the current runner.

Create only the dedicated control database once:

```bash
docker compose exec -T postgres createdb -U relay relay_test
# Configure TEST_DATABASE_URL in the ignored root .env with your local credentials.
NODE_ENV=test pnpm test:integration
```

The test role needs CREATEDB permission (provided by the local Compose/CI roles). Before tests, the runner creates a fresh random `relay_test_run_<uuid>` database, applies migrations there, and supplies its URL to Jest. Jest setup rejects direct use of the application/control database. A `finally` block drops only the run-owned random database; user databases and the control database are never dropped. Failure and SIGINT/SIGTERM paths also clean up the run. Readiness fault injection remains available inside the isolated test process.

`NODE_ENV=test pnpm test` runs both unit and integration suites. `pnpm test:compose` independently builds/starts an isolated Compose project using random temporary credentials and dynamically assigned loopback ports, verifies frontend and both health endpoints, and removes its own containers/network/volume in `finally`. It does not stop an existing dev project. `pnpm test:compose --fail-after-start` and `NODE_ENV=test pnpm test:integration --fail-after-create` deliberately return nonzero to exercise cleanup; these are verification flags, not normal test commands.

To run commands in a container with its internal database URL:

```bash
docker compose run --rm migrate pnpm db:migrate:deploy
```

The smoke E2E suite exercises desktop/mobile rendering, language, theme, unknown routes and browser errors against a production web build. API health integration tests use real PostgreSQL and a deliberately unreachable endpoint to verify readiness failure.

`TEST_DATABASE_URL` is server/test-only, required only by the isolated integration runner and never exposed through VITE variables.

## API and configuration

- `GET /health/live`: `{data:{status:"ok"}}`, independent of database availability.
- `GET /health/ready`: `{data:{status:"ok",dependencies:{database:"up"}}}`; HTTP 503 with `unavailable`/`down` when PostgreSQL cannot be queried.
- Auth, profile and session routes use `/api/v1`; see [Authentication](docs/authentication.md). Unknown routes use the standard error envelope.
- Development OpenAPI: <http://localhost:3000/api/docs>. It is disabled in production.
- Server-generated `X-Request-Id` correlates responses and minimal request logs. Tokens, bodies and query values are not logged.

| Variable                                            | Meaning                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `DATABASE_URL`                                      | Required server-only PostgreSQL URL; never expose through VITE variables |
| `APP_PORT`                                          | API port, default 3000                                                   |
| `NODE_ENV`                                          | development, test or production                                          |
| `LOG_LEVEL`                                         | Pino level, default info                                                 |
| `CORS_ORIGINS`                                      | Comma-separated exact HTTP(S) origins; wildcards rejected                |
| `VITE_API_URL`                                      | Public API base, default `/api/v1`; set at build time                    |
| `API_PROXY_TARGET`                                  | Optional Vite dev-only proxy target, default `http://localhost:3000`     |
| `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` | Compose database configuration                                           |
| `POSTGRES_PORT`, `WEB_PORT`                         | Loopback host ports, default 5433 and 8080                               |

## HTTP boundary behavior

`requestJson` accepts standard Headers/AbortSignal plus `timeoutMs` (default 10 seconds, integer 1–300000). Fetch failures become `ApiError` with `NETWORK_ERROR`; an internal deadline becomes `TIMEOUT`, both with transport status 0. Caller cancellation remains `AbortError`, including cancellation while reading a body. Timers/listeners are removed after completion. Invalid successful bodies yield `INVALID_RESPONSE`; non-JSON proxy failures yield `HTTP_ERROR`. Only bounded schema-validated public `{path,message}` details and request IDs cross this boundary; raw response bodies and remote error messages are not reflected. Authentication waits remain within the caller deadline. GET/HEAD retry once after refresh; unsafe mutations are not replayed.

Controllers use `respond(data)` and `respondPage(items, meta)` for explicit typed envelopes. The interceptor recognizes `HttpResult` instances rather than guessing from a `data` property; HTTP 204 has no body. Health uses explicit envelopes even for readiness HTTP 503. Services throw `DomainError` with a stable code, HTTP status and deliberately public message/details. Zod issues map to fixed public validation messages; unknown/framework exceptions never expose their internal message, stack or SQL to clients.

## Preferences and architecture checks

Only `relay.theme` and `relay.language` are stored in localStorage. Missing, corrupt or unavailable storage falls back to System/Russian; quota/security failures keep the UI usable. Passwords and tokens are never stored there. Guest preference changes survive reload; signed-in profile settings are restored from the server and edited on Profile. Frontend ESLint rules check layer direction, cross-slice imports and public slice APIs for aliases, relative imports, re-exports and dynamic imports. The local rule has regression fixtures and requires no plugin dependency.

## Real-time infrastructure status

Foundation has HTTP proxies only. Socket.IO/Gateway functionality is not implemented. Before Sprint 2, configure and test Vite WebSocket forwarding and the Nginx Socket.IO location, HTTP/1.1 Upgrade/Connection forwarding, timeouts and production WSS/TLS. This is an explicit prerequisite in the implementation plan.

## Project layout

```text
apps/api             NestJS modular monolith
apps/web             React application with FSD layers
packages/contracts   Framework-independent runtime transport contracts
infrastructure       Docker and Nginx configuration
docs                 Implementation plan, status and architecture decisions
frontend, backend    Unmodified historical prototype, outside workspace
```

The historical prototype is not security-reviewed for deployment and is not part of CI or Docker. Its original npm lockfiles are retained as archive artifacts; the active workspace uses only root `pnpm-lock.yaml`.

See [architecture](docs/architecture.md), [decisions](docs/adr/001-foundation.md) and [implementation plan](docs/IMPLEMENTATION_PLAN.md). No production deployment or push is performed by the local workflow.

## TypeScript compatibility

The active workspace pins TypeScript 6.0.3 uniformly. npm latest is 7.0.2, but ts-jest (<7) and typescript-eslint (<6.1) still require the compiler API available in 6.x. See [ADR-002](docs/adr/002-typescript-6.md) for registry ranges, official references and migration details. NodeNext resolution preserves CommonJS API/contracts output; web uses Bundler resolution without baseUrl. Legacy decorators and metadata remain enabled. Jest's VM flag supports Prisma dynamic imports only in tests.

## Authentication operations

See [setup, endpoints, security behavior and review limitations](docs/authentication.md) and [ADR-003](docs/adr/003-authentication.md). Development and production password creation/change use the HIBP password-range API and fail closed if it is unavailable. Test mode uses a deterministic local corpus; external-check behavior has separate unit coverage. Production requires HTTPS origins, Secure cookies and a real SMTP service with TLS. Local Compose explicitly runs development mode. No production deployment is included.
