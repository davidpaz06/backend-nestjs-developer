# Changelog

All notable changes to the `backend-nestjs-developer` skill are documented here.

This file follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-12-14

### Added

- `references/contract.md`, shared with the database, frontend and UX skills, and `scripts/check-contract.mjs`.
- CSRF protection (`CsrfGuard`, signed token for cross-site cookies), cookie options and the `JwtStrategy` cookie extractor.
- Tenant transactions, `app_rw` connection role and SQLSTATE to `DomainError` translation.
- `pnpm build` and `pnpm test` as a required last step.

### Fixed

- Rate limiting did nothing: `@Throttle` was used without `ThrottlerModule` or `ThrottlerGuard`.
- The exception filter sent internal messages to the client on 5xx errors.
- `RoleGuard` and the public-route check ignored class-level metadata.
- Guards were described as registered in `main.ts` but never were; they now use `APP_GUARD`.
- Default CORS origin is the front end (`http://localhost:5173`), not the API port.
- `LoggerService` created an inner `new Logger()`; it now extends `ConsoleLogger`.
- Package name corrected to `@resonance-components/datahandler`.
- The documented production start failed with `Cannot find module '@/...'`; the build now rewrites the alias with `tsc-alias`.

## [1.0.0] - 2026-09-02

Initial versioned release.

### Added

- `SKILL.md` with backend-engineer conventions and workflows for advisory, implementation, debugging, and scaffolding tasks.
- Tactical DDD guidance for simple projects and full bounded-context architectures.
- Bootstrap conventions for API versioning, Helmet, CORS, validation, response formatting, exception formatting, and throttling.
- Authentication guidance for JWT cookies and static or dynamic RBAC.
- Database, logging, error-handling, cross-context, controller, alias, naming, and anti-pattern references.
- `README.md` with the skill overview, installation options, requirements, and repository structure.

[1.0.0]: https://github.com/davidpaz06/backend-nestjs-developer/releases/tag/v1.0.0
