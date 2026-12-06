# Current architecture

Scope: Sprint 0 of specification 1.2. No authentication, messaging, sockets or domain data models are implemented. Independent review fixes strengthen Foundation boundaries without adding those features.

## Runtime

The browser loads a Vite-built React application. In development Vite proxies API/health requests to NestJS; in Compose an unprivileged Nginx serves static files and proxies those paths. NestJS has a Health module and a Database infrastructure module. HealthService performs dependency checks through a generated Prisma client and the PostgreSQL driver adapter. PostgreSQL is the only required external dependency.

Liveness deliberately ignores PostgreSQL. Readiness executes a bounded `SELECT 1`; an unreachable database yields HTTP 503 without leaking connection details. The API can start while PostgreSQL is unavailable and continue serving liveness. Compose additionally waits for migration completion before starting the API.

The initial database migration creates the `relay` namespace for future domain models. Foundation does not invent business tables to demonstrate a migration.

## Boundaries

Frontend imports flow from app to pages to features to shared; only layers in actual use exist. The appearance feature owns local theme state in Zustand; there is no duplicated server state. Theme and language persist through a small failure-tolerant localStorage boundary for nonsecret preferences. TanStack Query is configured for future server data. Shared HTTP parsing validates external responses with schemas. The HTTP client combines caller cancellation with a bounded deadline, separates NETWORK_ERROR/TIMEOUT from AbortError, validates response bodies/details and discards transport internals. No refresh or socket code is included before Authentication.

`@relay/contracts` publishes CommonJS JavaScript plus TypeScript declarations for both NestJS and Vite. It contains Zod schemas, response/error/pagination types and primitives only. No framework or persistence types cross this boundary.

## Configuration and transport

Root `.env` is server-side and ignored by Git/Docker. Only VITE-prefixed values enter the browser build. ConfigModule parses server configuration before bootstrap; errors identify field names without echoing secrets. Public configuration is validated before mounting the web application.

Health routes are excluded from `/api/v1`. Controllers return explicit `HttpResult` values using `respond`/`respondPage`, typed against shared response/pagination contracts. The interceptor uses the explicit class marker, keeps pagination meta at the envelope level, leaves HTTP 204 empty, and wraps bare domain values without inspecting their properties. The global filter emits correlated domain errors with stable codes and explicit public messages/details. Zod validation issues use fixed safe text; framework/unknown exception messages and stacks are never reflected. Swagger schemas are derived from shared health contracts. OpenAPI is disabled in production. Pino logs only request IDs, methods, paths without query values and status codes.

## Future constraints

Specification 1.2 remains authoritative for refresh generation ordering, nullable deleted-user passwords, message versions, chat revisions, personal revisions and bounded atomic manifests. These are future domain requirements, not completed features. Foundation introduces no Redis, file storage or mandatory queues.

## Test and architecture enforcement

Integration tests require NODE_ENV=test and explicit TEST_DATABASE_URL pointing to a separate local *_test control database. The runner validates configuration before connecting, creates a unique run-owned PostgreSQL database, migrates it, runs Jest, and drops only that generated database in finally. Direct Jest launches against the main/control database are blocked by setup. Test-only fixture controllers exercise HTTP envelopes and failure normalization and are not compiled into the API.

A local ESLint rule checks FSD layer direction and slice public APIs across static/dynamic imports and re-exports. Shared/app segments are not treated as independent slices. The rule is regression-tested as part of unit checks.

CI runs an isolated Compose smoke project with random temporary credentials, loopback ephemeral ports and cleanup on success/failure. The existing developer project is untouched. The current Nginx/Vite configuration forwards HTTP only; WebSocket upgrade support must be implemented and tested before Sprint 2.
