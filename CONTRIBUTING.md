# Contributing to Pages CMS

Use the [README](README.md) for setup and the [architecture](ARCHITECTURE.md) for boundaries. Open one PR per independent change. Explain the behavior and how you verified it.

## Implementation

- Put routing, loaders, guards, search validation, and pending/error boundaries in `src/routes`. Put product UI and client-side feature logic in `src/features/<domain>`, reusable cross-feature UI in `src/components`, client fetchers and queries in `src/client`, and request parsers in `src/shared/requests`.
- Keep API handlers thin. Put validation, permissions, and database behavior in server services. Runtime Drizzle imports belong in `src/server/db` and `src/server/auth` (test fixtures excepted).
- Prefer small functions, clear names, explicit boundary types and failures, and simple control flow. Normalize loose inputs at module boundaries. Use top-level type imports, verify external contracts, and limit and explain any unavoidable `any`.
- Reuse established patterns and keep configuration controls data-driven. Remove the old pattern when replacing it, and ask before removing intentional behavior. Preserve compatibility for released installations and provide forward migrations for persisted changes that require them.

## Verification

Cover changed behavior, including relevant permissions, persistence and public API cases. Start with focused tests. Run `pnpm validate` for routine checks. Integration, browser and package tests run separately. See [testing](docs/development/testing.md) for commands and coverage.

Follow the [interface conventions](docs/development/interface.md) for UI work and the [writing guide](docs/development/writing.md) for public docs. Update examples, changelog and outstanding work when affected. Start internal documentation at [docs/index.md](docs/index.md).

Keep release preparation in a separate PR. Follow the [publishing checklist](docs/development/testing.md#publishing-a-release).
