# Implementation progress

Source of truth: specification **1.2**. Current scope: **Sprint 0 independent review fixes** on `feat/relay-foundation`. Original foundation commit: `83fea07f830b327d2432debe6e5a165ab862c7c8`. Sprint 1 has not started. Status labels: TODO, IN_PROGRESS, BLOCKED, DONE.

This is the local verification record accompanying the fix commit. Git and the PR are authoritative for the published revision and live GitHub Actions status; this document does not substitute local results for remote CI.

## Review findings

| Finding                      | Status | Implementation and evidence                                                                                                                                                                                                                                           |
| ---------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01 HTTP client            | DONE   | Typed client error codes, NETWORK_ERROR, configurable deadline/TIMEOUT, caller AbortError (including body reads), Headers/Signal support, bounded validated details; private body/messages discarded; regression tests                                                |
| P1-02 response interceptor   | DONE   | Explicit HttpResult/respond/respondPage typed against contracts; pagination meta preserved; raw data property is not treated as an envelope; empty 204; health preserved; unit and test-only controller integration tests                                             |
| P1-03 domain errors          | DONE   | Stable codes, explicit safe public messages/status/details, request IDs; fixed safe Zod validation messages; framework/unknown internals never reflected; unit/integration tests                                                                                      |
| P1-04 test database safety   | DONE   | Explicit TEST_DATABASE_URL and NODE_ENV=test; loopback dedicated *_test control database distinct from app; fresh random run-owned database, migrations and guarded Jest setup; cleanup on success/failure; actual unsafe-launch rejection and fault cleanup verified |
| P2-01 FSD enforcement        | DONE   | Local ESLint rule for upward imports, cross-slice imports and slice public APIs, including aliases/relative paths/re-exports/dynamic literals; regression fixtures in unit command; no new dependencies                                                               |
| P2-02 preference persistence | DONE   | Only nonsecret theme/language stored; missing/corrupt/denied/quota fallback; RU/EN and light/dark/system tested; reload and OS theme changes tested in browsers                                                                                                       |
| P2-03 real-time prerequisite | DONE   | README/architecture/plan explicitly require Vite/Nginx WebSocket upgrade configuration and tests before Sprint 2; actual proxy/Gateway implementation remains TODO                                                                                                    |
| CI Compose verification      | DONE   | Build/start isolated project with random temporary credentials and ports, frontend/live/ready assertions, finally cleanup of own containers/network/volume/images; success and injected failure paths verified                                                        |
| Documentation                | DONE   | README, architecture, ADR, plan and this record updated                                                                                                                                                                                                               |
| Sprint 1 Authentication      | TODO   | Separate user approval required after repeat independent review                                                                                                                                                                                                       |

## Required local checks

| Check                                                  | Actual result                                                                                                     |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`                       | PASS; dependency versions and lockfile unchanged; no added dependencies                                           |
| `pnpm format:check`                                    | PASS                                                                                                              |
| `pnpm lint`                                            | PASS, including FSD boundaries                                                                                    |
| `pnpm typecheck`                                       | PASS for all active packages                                                                                      |
| `pnpm test:unit`                                       | PASS: 22 frontend, 21 API, 2 contracts tests, plus 1 Node FSD suite (46 total)                                    |
| `NODE_ENV=test LOG_LEVEL=silent pnpm test:integration` | PASS: 8 tests against a fresh real PostgreSQL database; migrated and removed by the guarded runner                |
| `pnpm build`                                           | PASS: contracts/API/web production output                                                                         |
| `CI=true pnpm test:e2e`                                | PASS: 4 tests across desktop/mobile                                                                               |
| `pnpm test:compose`                                    | PASS: production images and frontend/live/ready checks; isolated resources cleaned                                |
| Compose injected failure after startup                 | PASS: expected nonzero exit and no remaining containers/networks/volumes for that project                         |
| Integration injected failure after database creation   | PASS: expected nonzero exit; no run-owned databases remain; application/control databases preserved               |
| Unsafe integration launch                              | PASS: production NODE_ENV and non-test database rejected before access                                            |
| Diff/prototype/secrets review                          | PASS: only Foundation fixes; prototype and user specifications preserved; local credentials/build output excluded |

The initial restricted E2E attempt could not open a listening port (EPERM); the same tests passed with local-port permission. A formatting issue and unnecessary regex escapes were corrected; no check was disabled. Optional dependency lifecycle-script warnings remain from the existing pnpm allowlist and do not affect the passing checks.

## Technical decisions

- Explicit server envelope objects replace property-name heuristics; shared contracts remain framework-independent.
- Domain errors carry deliberately public fields. Unknown exceptions and framework messages are sanitized; Zod input/custom internal messages are not echoed.
- HTTP timeouts cover fetch and body consumption. Caller cancellation remains AbortError, not NETWORK_ERROR or TIMEOUT. No token refresh behavior was added.
- Each integration invocation creates a fresh UUID-named database on the explicit test server. Only that owned name is ever dropped; the control and application databases are not mutated or deleted. The test runner safety helper uses checked CommonJS/JSDoc shared with Jest.
- Local settings persist without secrets, and failure to access storage does not block the UI.
- CI smoke uses an isolated Compose project, random credentials and dynamic loopback ports. Finally cleanup also handles failures; SIGINT/SIGTERM request orderly cleanup. SIGKILL/daemon loss cannot guarantee cleanup and require manual inspection of the printed isolated project name.

## Remaining limitations and review checkpoint

- Authentication, messages, Socket.IO Gateway, attachments and demo are not implemented. No Sprint 1 work was started.
- Vite/Nginx currently proxy HTTP only. WebSocket upgrade, reconnect and WSS/TLS verification are mandatory before Sprint 2.
- Integration tests currently support loopback PostgreSQL only and require a test role with CREATEDB permission. Remote test hosts and database query parameters are intentionally rejected. Configure TEST_DATABASE_URL explicitly; never substitute a production URL.
- The existing dev Compose project is independent of smoke projects and is preserved. Stop it with `docker compose stop`; its volume remains intact.
- Remote CI is triggered by creating/reusing the feature-to-master PR after publishing the fix commit. Its result must be read from PR checks and the final task report.
- The authorized checkpoint commit message is `fix(foundation): address independent code review findings`; normal push and PR creation are authorized. Merge, force push, production deployment and starting Sprint 1 remain prohibited.

## TypeScript upgrade checkpoint

Registry latest: 7.0.2; newest stable 6.x: 6.0.3. All active packages use exactly 6.0.3. ts-jest 29.4.15 declares >=4.3 <7, and typescript-eslint 8.74.0 declares >=4.8.4 <6.1.0; no forced peers or prereleases are used. ADR-002 records official TypeScript 6/7 and Jest references. Deprecated node10/baseUrl were removed; API/contracts NodeNext retain CommonJS output; decorator metadata/strict checks remain enabled.

Compiler CLI version 6.0.3 verified at root and in all three workspace packages. Typecheck, 46 unit checks, 8 real PostgreSQL HTTP/DI/OpenAPI integration tests, production build and 4 browser tests passed after resolving the modern resolver's Swagger export and Prisma/Jest imports. Frozen install, format/lint, the Jest VM test launch and Compose verification passed before the checkpoint commit. Docker builder execution independently reported Version 6.0.3; the temporary verification tag was removed. Docker builder stages print their compiler version from the updated lockfile. Foundation merge is authorized only after new PR CI is successful and conflicts are absent. Sprint 1 authorization is now granted, but implementation starts only after Foundation merge.

Resume verification on 2026-12-17: frozen install, root/recursive compiler versions, format, lint, typecheck, 46 unit checks, 8 isolated PostgreSQL integration tests, production build, 4 E2E checks and Compose smoke passed again. OrbStack was restarted after the initial database preflight failed; application data was preserved. The isolated smoke project `relay-smoke-4d029c8cb463` was cleaned up. Registry recheck still reports latest stable TypeScript 7.0.2 and compatible compiler-API peer ranges.
