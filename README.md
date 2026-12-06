# Relay Chat

Relay Chat is being rebuilt from a small WebSocket prototype into a TypeScript monorepo. The current implementation is **Sprint 0: Foundation**, based on [specification 1.2](relay-chat-TZ-v1.2.md). Authentication, private conversations and message delivery are not implemented yet.

## Current implementation

- React/Vite application with Russian and English, light/dark/system themes, routing, an error boundary and accessible controls.
- NestJS API with validated configuration, Pino request IDs, CORS, Helmet, consistent response envelopes and development OpenAPI.
- PostgreSQL/Prisma infrastructure and real dependency checks at `/health/ready`.
- Shared Zod contracts, unit/integration tests, Playwright smoke tests and GitHub Actions configuration.
- Docker Compose with PostgreSQL, a migration job, API and an unprivileged Nginx frontend.

See [actual verification status](docs/PROGRESS.md) for checks and limitations. A workflow file does not mean a remote CI run has passed.

## Requirements

Node.js **24.21.0**, pnpm **10.32.1**, Docker with Compose and a running daemon. Use `.nvmrc` with your Node version manager. Enable Corepack with `corepack enable`; `corepack pnpm --version` must resolve the pinned package manager. If the system binary directory is not writable, enable shims in a user-owned directory already in PATH, for example `corepack enable --install-directory "$HOME/.npm-global/bin" pnpm`. If Corepack is unavailable, install `pnpm@10.32.1` explicitly.

## Local development

From the repository root:

```bash
cp .env.example .env
```

Set `POSTGRES_PASSWORD` to a random local password, and set `DATABASE_URL` to `postgresql://relay:YOUR_URL_ENCODED_PASSWORD@localhost:5433/relay`. Hexadecimal passwords need no URL escaping. Never commit `.env`. Existing PostgreSQL volumes retain their original credentials; changing `.env` does not change an existing database password.

```bash
pnpm install --frozen-lockfile
pnpm db:generate
docker compose up -d --wait postgres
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

PostgreSQL data is persistent. Do not use `down --volumes` unless you intend to delete local data. This is a local HTTP configuration, not a production TLS deployment. Redis, S3, antivirus and Mailpit are not required for Foundation; email support arrives with Authentication.

## Commands and checks

| Command                                   | Purpose / prerequisite                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm dev`                                | Generate Prisma first; build contracts/API and watch contracts, API and web              |
| `pnpm build`                              | Generate Prisma, build contracts, API and web; no live database required                 |
| `pnpm lint` / `pnpm lint:fix`             | ESLint for active workspace                                                              |
| `pnpm format` / `pnpm format:check`       | Format/check active code and documentation                                               |
| `pnpm typecheck`                          | Generate Prisma, build contracts and check workspace TypeScript                          |
| `pnpm test`                               | Unit tests followed by real PostgreSQL integration tests                                 |
| `pnpm test:unit`                          | Vitest for web/contracts, Jest for API                                                   |
| `pnpm test:integration`                   | Requires running PostgreSQL and applied migrations; use a dedicated test database        |
| `pnpm test:e2e`                           | Requires `pnpm build` and `pnpm exec playwright install chromium`; starts preview itself |
| `pnpm db:generate`                        | Generate Prisma client; requires a valid DATABASE_URL but no connection                  |
| `pnpm db:migrate --name descriptive_name` | Create/apply development migration; requires PostgreSQL and shadow database privileges   |
| `pnpm db:migrate:deploy`                  | Apply committed migrations to the configured database                                    |

Prisma reads root `.env`; exported environment variables take precedence. Integration tests do not skip when PostgreSQL is unavailable. Do not point future mutation tests at a production database. The initial migration creates the application `relay` schema; domain tables belong to later sprints.

For isolated integration tests, create a separate database with `docker compose exec -T postgres createdb -U relay relay_test`. In a separate terminal, export `DATABASE_URL` using your local credentials and database name `relay_test`, then run `pnpm db:migrate:deploy` and `pnpm test:integration`. This separate database was used for final local integration verification; CI creates its own PostgreSQL service/database.

To run commands in a container with its internal database URL:

```bash
docker compose run --rm migrate pnpm db:migrate:deploy
```

The smoke E2E suite exercises desktop/mobile rendering, language, theme, unknown routes and browser errors against a production web build. API health integration tests use real PostgreSQL and a deliberately unreachable endpoint to verify readiness failure.

## API and configuration

- `GET /health/live`: `{data:{status:"ok"}}`, independent of database availability.
- `GET /health/ready`: `{data:{status:"ok",dependencies:{database:"up"}}}`; HTTP 503 with `unavailable`/`down` when PostgreSQL cannot be queried.
- Future resource routes use `/api/v1`; unknown routes already use the standard error envelope.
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
