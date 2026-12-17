# ADR-002: TypeScript 6 compatibility baseline

Status: accepted. Verification is recorded in PROGRESS.md.

The npm registry reports TypeScript 7.0.2 as latest stable; stable 6.x releases are 6.0.2 and 6.0.3. The active workspace uses exactly 6.0.3. The historical prototype is unchanged.

The installed ts-jest 29.4.15 requires TypeScript >=4.3 <7; typescript-eslint 8.74.0 requires >=4.8.4 <6.1.0. Registry recheck on 2026-12-17 confirms ts-jest 29.4.15 is still latest and typescript-eslint 8.76.0 retains the same TypeScript range. Forcing TypeScript 7 would violate both supported peer ranges. Microsoft's TypeScript 7 announcement explains that 7.0 lacks the previous programmatic compiler API and offers a TypeScript 6 compatibility package/aliases for API-based tools. A split compiler/API installation adds no needed Foundation capability; use the newest compatible stable 6.x uniformly instead. No prerelease or peer override is used.

API/contracts use NodeNext resolution, which preserves CommonJS output for their existing package formats. Legacy decorators and emitDecoratorMetadata remain enabled in API; ts-jest uses isolated module compilation with the same compiler. Web retains Bundler resolution and explicit relative paths, removing baseUrl. Explicit root directories prevent TypeScript 6's changed rootDir default from altering output paths. No broad deprecation suppression is used.

Verification must include actual NestJS DI/health/OpenAPI requests against PostgreSQL, Jest/Vitest, shared contracts, production output, browser tests and Docker images using the updated lockfile. The chosen version is a compatibility baseline, not a claim that native TypeScript 7 lacks decorator syntax.

Sources:

- [TypeScript 6 release](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)
- [TypeScript 7 and API compatibility packages](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
- Registry: `pnpm view typescript dist-tags --json`, `pnpm view typescript@6 version --json`, `pnpm view ts-jest@29.4.15 peerDependencies --json`, `pnpm view typescript-eslint@8.74.0 peerDependencies --json`.

Jest maps generated relative .js specifiers to TypeScript source during tests. Because NodeNext preserves Prisma dynamic imports, Jest is launched with Node's documented --experimental-vm-modules flag. This enables test VM imports and does not change the API's CommonJS package format. The small test-database guard is CommonJS JavaScript with checked JSDoc types so the native Node runner and Jest share one implementation without mixed package-mode transforms. No test or strict check is suppressed. Docker builder stages print the actual compiler version after frozen installation.

[Jest dynamic-import/VM guidance](https://jestjs.io/docs/ecmascript-modules).
