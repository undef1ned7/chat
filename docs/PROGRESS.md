# Implementation progress

Source of truth: specification **1.2**. Current checkpoint: **Sprint 0 — Foundation, DONE locally**. No Sprint 1 work has started. Status labels: TODO, IN_PROGRESS, BLOCKED, DONE.

## Deliverables

| Work                                          | Status | Evidence                                                                                                                                                                     |
| --------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preserve prototype/user files and Git history | DONE   | `frontend/` and `backend/` have no diff; all user specification versions remain; existing Git history preserved                                                              |
| Feature branch                                | DONE   | `feat/relay-foundation`; publication explicitly authorized for independent review; no production deployment                                                                  |
| pnpm workspace and lockfile                   | DONE   | Node 24.21.0, pnpm 10.32.1; exact direct versions; frozen installation verified                                                                                              |
| Shared runtime contracts                      | DONE   | Both applications import `@relay/contracts`; response/error/pagination/health/primitives schemas; 2 unit tests                                                               |
| React/FSD foundation                          | DONE   | Router, Query provider, local appearance store, Tailwind/shadcn-style Button, RU/EN, themes, error boundary, 404, HTTP client, env validation; 6 unit tests                  |
| NestJS foundation                             | DONE   | Config validation, modular health/database services, response/error envelopes, request ID, Pino, Helmet, allowlisted CORS, development OpenAPI, shutdown hooks; 2 unit tests |
| PostgreSQL and Prisma                         | DONE   | Generated client, bounded real readiness query and committed relay namespace migration; applied to dev and separate test databases                                           |
| Integration tests                             | DONE   | 4 HTTP tests against real PostgreSQL in `relay_test`; unavailable-database path makes a real failed connection                                                               |
| Production build                              | DONE   | Contracts, API and frontend build successfully                                                                                                                               |
| Smoke E2E                                     | DONE   | 2 Playwright tests: desktop and mobile; production web build, localization/theme/routing/browser errors                                                                      |
| Docker Compose                                | DONE   | Images built; migration job exits 0; PostgreSQL/API/web healthy; health endpoints through Nginx                                                                              |
| Dev command                                   | DONE   | `pnpm dev` starts all watchers; HTTP 200 frontend/API/Vite proxy; development processes stopped after verification                                                           |
| CI configuration                              | DONE   | Frozen install, format/lint/types/unit/integration/build/E2E and Docker image build configured                                                                               |
| Remote GitHub CI execution                    | TODO   | Not executed; workflow triggers on pull requests and main/master pushes, not feature-branch publication alone; local checks passed                                           |
| Documentation and review                      | DONE   | README, plan, architecture, accepted ADR, AGENTS scope append, diff and credential scan checked                                                                              |
| Sprint 1 — Authentication                     | TODO   | Requires explicit user confirmation at this checkpoint                                                                                                                       |

## Executed verification

| Command / scenario                                       | Result                                                                                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm install`                                           | PASS; initial dependency resolution and lockfile creation                                                                      |
| `pnpm install --frozen-lockfile --offline`               | PASS; cached lockfile consistency                                                                                              |
| `CI=true corepack pnpm install --frozen-lockfile`        | PASS; clean reinstall using the normal user store, no dependency on temporary tooling                                          |
| `pnpm db:generate`                                       | PASS                                                                                                                           |
| `pnpm db:migrate:deploy`                                 | PASS on `relay` and `relay_test`                                                                                               |
| `pnpm db:migrate --create-only --name foundation_verify` | PASS against `relay_test`; generated an empty verification migration, removed without applying it                              |
| `pnpm format` / `pnpm format:check`                      | PASS                                                                                                                           |
| `pnpm lint`                                              | PASS                                                                                                                           |
| `pnpm typecheck`                                         | PASS for all active packages                                                                                                   |
| `pnpm test:unit`                                         | PASS: 10 tests across contracts/web/API                                                                                        |
| `pnpm test:integration`                                  | PASS: 4 tests; final run against separate real `relay_test` database                                                           |
| `pnpm test`                                              | PASS: unit plus integration                                                                                                    |
| `pnpm build`                                             | PASS; production frontend bundle without chunk-size warnings                                                                   |
| `pnpm exec playwright install chromium`                  | PASS                                                                                                                           |
| `pnpm test:e2e`                                          | PASS: 2 desktop/mobile smoke tests                                                                                             |
| `docker compose build`                                   | PASS: API, migration and web images                                                                                            |
| `docker compose up -d --build --wait`                    | PASS; migration exits 0, long-running services healthy                                                                         |
| Real PostgreSQL stop/restart                             | PASS: readiness 503, liveness 200 during outage; readiness returns 200 after recovery                                          |
| API SIGTERM shutdown/restart                             | PASS: shutdown completes without forced SIGKILL; Nest propagates SIGTERM (container exit 143), then restarts healthy           |
| Production `/api/docs`                                   | PASS: HTTP 404, documentation disabled                                                                                         |
| Browser through Compose/Nginx at 360px                   | PASS: rendered heading and no page errors; mobile screenshot inspected                                                         |
| `git diff --check` and prototype diff                    | PASS; historical implementation unchanged                                                                                      |
| Secret review                                            | PASS for local generated credential and private-key patterns in reviewable files; `.env` and generated/build artifacts ignored |

Initial failures in URL validation, Swagger schema typing, logger DI and database port publication were corrected before the passing runs. No required local check remains failing or blocked. These checks establish Foundation behavior, not full messenger behavior or production certification.

## Environment and operating state

Node 24.21.0; npm 11.19.0; pnpm 10.32.1; Docker 29.4.0; Compose 5.1.2. OrbStack was started for verification. Corepack shims are enabled in the existing user PATH directory `~/.npm-global/bin`; writing shims to `/usr/local/bin` was denied by filesystem ownership, so a user-owned location was used successfully.

A local `.env` with a random database password was created and is ignored by Git and Docker. No real secrets are committed or included in browser assets. The local Compose application is left running at <http://localhost:8080>; PostgreSQL is bound only to loopback port 5433. Stop it with `docker compose stop`; its data volume is preserved.

## Scope and remaining limitations

- Authentication, email, conversations, messages, sockets, files and demo are TODO in later sprints. No corresponding DTO/module stubs were added.
- Redis, S3/MinIO and Mailpit are not Foundation dependencies. Forms, Socket.IO and auth libraries will be added when first used.
- Theme/language preferences are currently in memory; persistent account preferences belong to later work.
- The original prototype's npm lockfiles remain as historical artifacts outside the workspace. The active workspace has one root pnpm lockfile.
- Remote GitHub Actions execution and production deployment have not happened. Local Docker uses HTTP; production TLS and later-release acceptance remain future work.
- Smoke tests are not a full accessibility audit or load test. No performance or coverage target from later releases is claimed achieved.
- pnpm intentionally permits only Prisma/engine/esbuild lifecycle scripts; optional watcher rebuild and Scarf lifecycle scripts are not required for the verified builds.

## Changed artifacts

Active implementation: `apps/api/`, `apps/web/`, `packages/contracts/`, `infrastructure/`, `tests/e2e/`. Root configuration: package/workspace/lockfile, Node/pnpm pins, TypeScript, ESLint, Prettier, Playwright, `.env.example`, Docker ignore/Compose and CI workflow. Documentation: README, architecture, implementation plan, this progress file, ADR-001 and an appended scope section in the existing AGENTS.md. Historical prototype and user specifications were preserved.

## Independent review publication checkpoint

The user authorized one foundation commit and a normal push of `feat/relay-foundation` to `origin` for independent review. No merge, force push, production deployment or Sprint 1 work is authorized. The commit message is `feat: initialize Relay Chat monorepo foundation`. The resulting commit SHA and remote branch verification are reported after publication; Git is authoritative for the published revision.

Before preparing this review commit, lint, format:check, typecheck, all 10 unit tests, all 4 integration tests against the separate real `relay_test` database, the production build and both desktop/mobile E2E tests were rerun successfully. The existing prototype was compared against HEAD and remains unchanged.

The entire candidate file set was inspected and scanned for the actual local database credential, private-key blocks and common access-token patterns. No matching credentials or forbidden artifacts were found. `.gitignore` and `.dockerignore` now additionally exclude private keys, local PostgreSQL directories/backups, logs, caches and temporary files. Ignore rules were checked against representative forbidden paths while keeping `.env.example`, migration SQL and the lockfile eligible for version control. The final staged index is checked again before commit.
