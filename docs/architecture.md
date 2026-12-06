# Current architecture

Scope: Sprint 0 of specification 1.2. No authentication, messaging, sockets or domain data models are implemented.

## Runtime

The browser loads a Vite-built React application. In development Vite proxies API/health requests to NestJS; in Compose an unprivileged Nginx serves static files and proxies those paths. NestJS has a Health module and a Database infrastructure module. HealthService performs dependency checks through a generated Prisma client and the PostgreSQL driver adapter. PostgreSQL is the only required external dependency.

Liveness deliberately ignores PostgreSQL. Readiness executes a bounded `SELECT 1`; an unreachable database yields HTTP 503 without leaking connection details. The API can start while PostgreSQL is unavailable and continue serving liveness. Compose additionally waits for migration completion before starting the API.

The initial database migration creates the `relay` namespace for future domain models. Foundation does not invent business tables to demonstrate a migration.

## Boundaries

Frontend imports flow from app to pages to features to shared; only layers in actual use exist. The appearance feature owns local theme state in Zustand; there is no duplicated server state. TanStack Query is configured for future server data. Shared HTTP parsing validates external responses with schemas. No refresh or socket code is included before Authentication.

`@relay/contracts` publishes CommonJS JavaScript plus TypeScript declarations for both NestJS and Vite. It contains Zod schemas, response/error/pagination types and primitives only. No framework or persistence types cross this boundary.

## Configuration and transport

Root `.env` is server-side and ignored by Git/Docker. Only VITE-prefixed values enter the browser build. ConfigModule parses server configuration before bootstrap; errors identify field names without echoing secrets. Public configuration is validated before mounting the web application.

Health routes are excluded from `/api/v1`. Controllers return data; a global interceptor wraps successful results in `{data}`. The global filter emits correlated errors without exception internals. Swagger schemas are derived from shared health contracts. OpenAPI is disabled in production. Pino logs only request IDs, methods, paths without query values and status codes.

## Future constraints

Specification 1.2 remains authoritative for refresh generation ordering, nullable deleted-user passwords, message versions, chat revisions, personal revisions and bounded atomic manifests. These are future domain requirements, not completed features. Foundation introduces no Redis, file storage or mandatory queues.
