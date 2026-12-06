# Implementation plan

Source of truth: specification 1.2. Earlier specification files are historical. This document is a sequence of deliverables, not a claim of completion.

| Sprint                            | Deliverable                                                                                     | Acceptance focus                                                                    |
| --------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 0 — Foundation                    | Workspace, shared contracts, React/FSD, NestJS, Prisma/PostgreSQL, Docker, CI and documentation | Install, lint, format, types, unit/integration, build, smoke E2E, Compose readiness |
| 1 — Authentication                | Users/sessions/refresh generations, email verification, password recovery, protected routes     | Atomic rotation, replay, rollback, concurrent tabs, logout, CSRF, rate limits       |
| 2 — Direct messaging              | Unique DIRECT, text messages, history, read cursor/unread                                       | Membership checks, persistence before ACK, concurrency and pagination               |
| 3 — Reliability                   | Optimistic state, unknown/failed, retry, manifest and snapshot reconciliation                   | Lost ACK, commit without emit, stale revisions and reconnect                        |
| 4 — MVP completion                | Responsive accessible localized UI, docs, performance and security checks                       | Full P0 checklist in specification §23.1                                            |
| 5 — Groups and advanced messaging | Membership periods, edit/delete/reply, receipts, files, search                                  | Visibility periods, terminal deletion, authorized downloads and scanner             |
| 6 — Public release                | Isolated demo, quotas, TTL cleanup and deployment                                               | Full P1 checklist, security and backup/restore                                      |
| 7 — Extensions                    | Reactions, Redis/outbox, push/PWA/audio if requested                                            | Distributed consistency and degradation                                             |

## Foundation acceptance sequence

1. Preserve user changes and prototype; create `feat/relay-foundation`.
2. Install pinned workspace dependencies and generate Prisma.
3. Apply the committed namespace migration against real PostgreSQL.
4. Check formatting, lint, types, unit tests and production builds.
5. Run HTTP integration tests with real PostgreSQL, including unreachable-database readiness.
6. Run desktop/mobile Playwright smoke tests against the production web build.
7. Build and start Compose; verify health endpoints through Nginx and graceful shutdown.
8. Review diff, ignored secrets, dependencies and actual status.

Security, accessibility, localization and tests accompany each implemented feature. Do not begin Sprint 1 until the user approves the Sprint 0 checkpoint; failed or unavailable required checks keep Foundation incomplete.
