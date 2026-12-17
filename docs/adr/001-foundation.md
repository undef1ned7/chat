# ADR-001: Foundation boundaries and toolchain

Status: accepted for Sprint 0.

## Context

The existing repository is a small React/Express native-WebSocket prototype. Specification 1.2 requires a pnpm workspace and NestJS without implementing Authentication yet. User-owned specifications and engineering instructions are uncommitted and must be preserved.

## Decision

Keep the historical `frontend/` and `backend/` unchanged outside the workspace. Build active applications in `apps/` and share validated transport contracts through `packages/contracts`. Keep the existing AGENTS.md instructions and append current scope guidance. Do not create empty slices, general repositories, shared config packages or future domain modules.

Pin Node 24.21.0, pnpm 10.32.1 and direct dependencies. Use NestJS 11 with the TypeScript 6.0.3 compatibility baseline (ADR-002) rather than combining the latest NestJS ESM major with an unrelated TypeScript major. Use Prisma 7 with the PostgreSQL driver adapter and generated CommonJS client. The same generated client is compiled into API output. Vitest covers frontend/contracts; Jest covers NestJS. Shared contracts build before consumers.

Use PostgreSQL only for required infrastructure. The initial migration creates the application's `relay` schema. No placeholder tables or application-level dummy writes are needed. Use a one-shot migration container before API readiness and an unprivileged Nginx runtime. Mailpit belongs to the first actual email feature.

Theme primitives use the shadcn approach (owned component source, Radix Slot, CVA, Tailwind utilities) with components.json for further additions. Contrast-adjusted primary colors are used for text/buttons; the original proposed accent is not assumed to pass every contrast pairing. Theme and language persist through a failure-tolerant localStorage boundary for nonsecret settings; missing or invalid values fall back to System/Russian. React Hook Form, Socket.IO, JWT and Argon2id will be installed with their first actual feature instead of remaining unused Foundation dependencies. Backend value imports used by decorator metadata are retained for dependency injection.

## Alternatives

Moving the original files would lose the immediately available reference prototype. Adding a backend CLI, repositories for every model, a monorepo task framework or Redis would add no necessary Foundation behavior. Domain-model migrations are deferred until those models are designed and tested.

## Consequences

The active workspace has one lockfile; archived npm lockfiles remain outside it. Node/pnpm pins must be updated deliberately. `pnpm build` and `pnpm typecheck` generate Prisma first. Docker builds do not need a live PostgreSQL instance. Test failures and environment limitations must remain visible in PROGRESS.md. Framework compatibility documentation and registry peer checks are recorded below; they do not substitute for builds and tests.

## Compatibility references

- [NestJS version compatibility](https://docs.nestjs.com/faq/versions)
- [Prisma system requirements](https://docs.prisma.io/docs/orm/reference/system-requirements)
- [Vite requirements](https://vite.dev/guide/)
- [pnpm installation compatibility](https://pnpm.io/installation)
- [Tailwind Vite integration](https://tailwindcss.com/docs/installation/using-vite)
- [shadcn Vite setup](https://ui.shadcn.com/docs/installation/vite)

Registry metadata was checked for engines and peer ranges before exact version selection. Later major releases exist; this is a deliberate compatible baseline.
