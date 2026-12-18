# Authentication — Sprint 1

Foundation PR #1 is merged. Authentication uses a separate feature branch and requires independent review before merge. This implementation is not a substitute for a deployment security audit.

Independent review findings (P1-01 through P1-04, P2-01) have been addressed in this revision. See PROGRESS.md for details.

## Local setup

Keep `.env` ignored. Set `JWT_ACCESS_SECRET` using `openssl rand -hex 32`; do not reuse a published fixture value. Keep the existing PostgreSQL credentials/volume. Run:

```bash
pnpm install --frozen-lockfile
pnpm db:generate
docker compose up -d --wait postgres mailpit
pnpm db:migrate:deploy
pnpm dev
```

Open http://localhost:5173 and the Mailpit inbox at http://localhost:8025. Native API uses `SMTP_HOST=localhost`, port 1025, no TLS locally. `APP_URL` is the public URL used in verification/recovery links. Mailpit messages are local development data; use synthetic accounts.

For the full local container application, `docker compose up --build -d --wait` serves http://localhost:8080. Container-specific `COMPOSE_APP_URL`, `COMPOSE_SMTP_HOST` and `COMPOSE_SMTP_PORT` default to that public web address, `mailpit` and 1025; this keeps native SMTP hostnames separate from container DNS. API_NODE_ENV defaults to development for local HTTP. SMTP_USER/SMTP_PASSWORD are server-only. SMTP_SECURE selects implicit TLS; production always also requires TLS and HTTPS application/CORS origins. JWT secrets and SMTP credentials are not VITE variables.

Production configuration is deliberately not supplied: HTTPS termination, real SMTP, unique secrets, exact CORS origins and an explicitly reviewed proxy trust policy are prerequisites. The API does not trust arbitrary X-Forwarded-For headers. In default Nginx topology, clients share the proxy IP for IP-based limits; review trusted proxy hops before deployment. Secure is never disabled for NODE_ENV=production.

Registration commits the account before SMTP delivery. If transport fails, the API returns 503; sign in and request verification resend instead of attempting duplicate registration. Forgot-password uses the same generic success body for known/unknown active accounts and checks SMTP availability in both cases. Email tokens are 256-bit secrets, hashed in the database, expire in 24 hours/30 minutes and are invalidated on reissue. Links use fragments that the frontend removes immediately.

## HTTP endpoints

All paths below have prefix `/api/v1`. Successful responses use `{data:...}`; errors use the shared public envelope and request ID. OpenAPI is available at `/api/docs` outside production.

| Method | Path                      | Access / result                                                                  |
| ------ | ------------------------- | -------------------------------------------------------------------------------- |
| GET    | /auth/csrf                | Public; CSRF header token with host-only HttpOnly cookie                         |
| POST   | /auth/register            | Public + CSRF; account/settings and verification mail, 201                       |
| POST   | /auth/login               | Public + CSRF; access JWT and new refresh-cookie family                          |
| POST   | /auth/refresh             | Refresh cookie + CSRF; rotates generation and returns access JWT                 |
| POST   | /auth/logout              | Bearer + CSRF; revokes current session and clears cookie                         |
| POST   | /auth/logout-all          | Bearer + CSRF; revokes every session                                             |
| POST   | /auth/verify-email        | Public + CSRF; consumes verification token                                       |
| POST   | /auth/resend-verification | Bearer + CSRF; invalidates prior verification link                               |
| POST   | /auth/forgot-password     | Public + CSRF; generic recovery result                                           |
| POST   | /auth/reset-password      | Public + CSRF; one-time token, changes password, revokes all sessions            |
| PATCH  | /auth/password            | Verified bearer + CSRF; current password, changes password, revokes all sessions |
| GET    | /users/me                 | Bearer; own private profile/settings, never credentials                          |
| PATCH  | /users/me                 | Verified bearer + CSRF; username/displayName/bio/theme/language                  |
| GET    | /sessions                 | Bearer; own live sessions and current flag                                       |
| DELETE | /sessions/:sessionId      | Bearer + CSRF; ownership-checked revocation                                      |

Unsafe requests require an exact allowed Origin and X-CSRF-Token. Login/registration identifiers are case-insensitive; PostgreSQL expression indexes also protect concurrent inserts. Terms acknowledgement is required. Passwords are 12–128 Unicode code points and are not trimmed. HTTP APIs recheck current session/deleted state on every protected request. Unverified users may view their profile, manage sessions, resend verification and exit; profile mutation/password change require verification. Password recovery remains available.

See ADR-003 for lock ordering, cookie attributes, race/replay behavior and the HIBP prefix check. Recovery/verification tokens, refresh secrets, passwords and access JWTs are not logged. User profiles are stored only in TanStack Query, access credentials only in volatile module memory. Local/session storage contains no auth tokens. Theme/language may be cached locally; profile form settings persist on the server and are restored on login/reload.

A refresh loser within ten seconds gets 409 without Set-Cookie or revocation. Each tab has single-flight, Web Locks serialize refresh/login across tabs, and BroadcastChannel sends only completion/logout events. A conflict waits one second and retries at most twice. Lost Set-Cookie after commit requires login; old secrets are never recovered. GET/HEAD can retry once after a 401; unsafe mutations must be checked before a manual retry. Caller timeouts/cancellation also cover auth waits. Password change/reset revokes all sessions and requires login again.

## Verification

Use the dedicated local `*_test` control database and CREATEDB permission described in README. All mutation tests create a separate random database; no application database is reset. Start PostgreSQL and Mailpit first:

```bash
NODE_ENV=test LOG_LEVEL=silent pnpm test:integration
pnpm build
CI=true pnpm test:e2e
pnpm test:compose
```

E2E creates/migrates a run-owned database, starts the real built API on a free port and Vite preview on 4173 with API proxy, exercises real SMTP emails, then terminates its child API and drops only its own database. SMTP tests query `MAILPIT_API_URL` (default http://localhost:8025) with unique synthetic addresses. They do not delete other local inbox messages. The CI service provides Mailpit on 1025/8025. Ports/services are required; unavailable prerequisites fail rather than skip.

Desktop and mobile cover registration, verification, profile/settings persistence, remember-me, reload, two-tab rotation/logout, no token storage and width. Session revocation/recovery also runs on desktop; its duplicate mobile case is deliberately omitted. Unit tests cover transport cancellation/deadlines, safe retry, single-flight, conflict retry bounds, stale refresh after logout, Argon2 and compromised-password checks. Integration tests use real PostgreSQL triggers to fail after consume/insert/link and verify rollback/cookie behavior.

Privacy, notifications, account deletion and avatars are P1. No chat UI, messaging or Socket.IO Gateway is implemented. Immediate socket revocation must be integrated and tested in Sprint 2. Durable mail retries, distributed rate limits and production TLS/proxy configuration require their own review. No production deployment is performed.
