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

## Independent Foundation review corrections

- P1-01: bounded HTTP requests, network/timeout/cancellation distinctions, validated public errors/details.
- P1-02/P1-03: explicit response envelopes/204 behavior and safe extensible domain/validation error normalization, tested with test-only controllers.
- P1-04: guarded TEST_DATABASE_URL and run-owned temporary PostgreSQL databases; never reuse/drop application databases.
- P2-01/P2-02: automatic FSD boundary checks and persistent, failure-tolerant nonsecret preferences.
- CI: build/start isolated Compose, verify frontend/liveness/readiness, always clean up its resources.

## Independent Sprint 1 Authentication review corrections

- P1-01 (auth review): Session identity isolation — server-provided generation, cross-tab synchronization, session identity validation on all authenticated requests, BroadcastChannel sends only sessionId.
- P1-02 (auth review): Stale request protection — session identity checks in retry logic, unsafe mutations never auto-retry, stale refresh cannot restore cleared session.
- P1-03 (auth review): CSRF lifecycle — separate expiry tracking, single-flight re-fetch on CSRF_REJECTED, error state cleared without infinite retries, unsafe mutations never auto-retry on CSRF errors.
- P1-04 (auth review): Password recovery enumeration — identical generic response for all account states, constant-time processing, SMTP errors logged safely.
- P2-01 (auth review): Trusted proxy configuration — documented for Sprint 2 deployment; IP-based rate limit isolation behind proxy to be configured at deployment.

## Mandatory prerequisite before Sprint 2 (P2-03)

- Configure Vite Socket.IO WebSocket forwarding (`ws: true`) against the actual authenticated socket transport.
- Configure a dedicated Nginx Socket.IO location, HTTP/1.1 Upgrade/Connection headers, proxy timeouts and production WSS/TLS.
- Test the handshake, upgrade, reconnect and two independent authorized clients through both proxies.
- Do not mark real-time infrastructure ready until these checks pass. No Gateway is implemented in Foundation.

After the review-fix commit is published, create/reuse the feature-to-master PR, report GitHub Actions status and stop for another independent review. Sprint 1 still requires separate user approval.

## Authorized Sprint 1 acceptance

Foundation PR #1 is merged after TypeScript 6.0.3 migration and green CI. The subsequent user request authorizes Authentication on `feat/authentication` and publication of a separate PR; it must remain open for independent review. Sprint 2 remains out of scope.

1. Add users/settings, sessions/generations, one-time tokens and PostgreSQL auth counters with database constraints.
2. Implement protected HTTP identity, real SMTP, password operations, ordered transactional refresh and immediate HTTP revocation.
3. Prove uniqueness/concurrency, rollback at each rotation step, replay/conflict/lost response, deletion/expiry/verification, CSRF/limits and production cookie policy against isolated PostgreSQL.
4. Implement query-backed profile, localized forms, guest/protected routes, volatile access storage, bounded single-flight/cross-tab refresh and session management.
5. Run E2E against real API, run-owned database and SMTP, including reload, two tabs, profile persistence, recovery and revocation.
6. Review complete diff/new files for secrets/artifacts, preserve prototype, run all required checks, commit/push and create the Authentication PR. Report actual CI and stop before merge/Sprint 2.
