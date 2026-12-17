# Relay Chat — Engineering Guidelines

## Project Overview

Relay Chat is a production-oriented real-time
messaging application built with React, TypeScript,
NestJS, PostgreSQL, Prisma and Socket.IO.

The project must demonstrate professional software
engineering practices, maintainable architecture,
security and reliable real-time communication.

## Architecture

- Use pnpm workspaces.
- Use Feature-Sliced Design on the frontend.
- Use a modular monolith on the backend.
- Keep business logic inside application services.
- Share API and socket contracts between applications.
- Avoid unnecessary abstractions and overengineering.
- Do not introduce microservices without justification.

## Coding Standards

- Enable strict TypeScript.
- Avoid any unless explicitly justified.
- Use descriptive variable and function names.
- Keep components focused on a single responsibility.
- Follow existing project conventions.
- Do not duplicate server state in Zustand.
- Use TanStack Query for server state.
- Use runtime validation for external input.
- Do not add unnecessary comments.
- Document non-obvious architectural decisions.

## Security

- Never expose secrets in source code.
- Never store refresh tokens in localStorage.
- Validate all HTTP and WebSocket payloads.
- Verify authorization for every protected resource.
- Never trust client-provided user identifiers.
- Prevent access to unauthorized conversations.
- Never log passwords, tokens or private messages.

## Messaging

- Persist messages before acknowledging success.
- Use clientMessageId for idempotency.
- Prevent message duplication.
- Support optimistic UI and failed message retries.
- Implement reconnect and data synchronization.
- Use cursor-based message pagination.
- Verify chat membership on every mutation.

## Testing

- Write unit tests for business logic.
- Write integration tests for critical API endpoints.
- Test real-time communication between users.
- Add Playwright tests for main user flows.
- Run lint, typecheck, tests and build.
- Do not mark work complete if checks fail.

## Git Workflow

- Follow Conventional Commits.
- Keep commits focused and understandable.
- Do not modify unrelated files.
- Do not rewrite existing Git history.
- Do not fabricate commits or contribution activity.
- Do not push or deploy without authorization.

## Task Execution

For every development task:

1. Inspect the existing implementation.
2. Identify dependencies and affected modules.
3. Explain the implementation approach.
4. Implement the feature.
5. Add or update tests.
6. Run relevant checks.
7. Update documentation.
8. Summarize changes and remaining limitations.

Never implement unrelated features without a reason.
Never claim that untested functionality is working.

## Current implementation scope

- `relay-chat-TZ-v1.2.md` is the current specification; earlier versions are historical.
- Sprint 0 is merged. Sprint 1 Authentication is explicitly authorized; do not start Sprint 2 or merge the Authentication PR.
- Active workspace: `apps/web`, `apps/api`, `packages/contracts`.
- Preserve `frontend/` and `backend/` as the original prototype; they are outside workspace checks.
- Do not overwrite existing user changes.
- Foundation requires PostgreSQL only; Redis, object storage and message delivery are later work.
- Use `docs/PROGRESS.md` for actual status. DONE requires successful relevant checks.
- Shared counters must eventually use decimal strings; message version, chat revision and personalRevision have distinct scopes.
- Root scripts and local/container prerequisites are documented in README.md.
