# Pages CMS core

## Architecture and code

- Read [ARCHITECTURE.md](ARCHITECTURE.md) before changing subsystem boundaries. Record consequential or surprising decisions and their rationale there.
- Core must work independently of hosted. Expose generic extension contracts. Keep paid behavior and hosted providers in hosted.
- Keep routes thin. Put routing and loaders in `src/routes`, domain UI in `src/features`, reusable UI in `src/components`, client queries in `src/client` and shared request parsers in `src/shared/requests`.
- Enforce permissions and database behavior in server services. Confine runtime Drizzle imports to `src/server/db` and `src/server/auth` outside test fixtures.
- Prefer small functions, clear names, simple control flow and explicit failures. Comment on non-obvious intent, constraints and contracts.
- Validate external inputs, use explicit boundary types and top-level type imports, and explain unavoidable `any`.
- Keep configuration controls data-driven. Remove superseded code. Ask before removing intentional behavior. Preserve released contracts and add forward migrations for persisted changes.
- For UI work, follow the [interface conventions](docs/development/interface.md). Reuse existing components first. Add missing primitives from the shadcn/ui registry. Preserve loaded data, localize feedback and test slow and failed reads on desktop and mobile.

## Testing

- Cover changed behavior at the narrowest useful level. For bugs, reproduce the failure in a regression test. Reuse nearby fixtures and run every changed test. Fix failures or explain why an expectation is stale when updating it.
- Put Vitest cases beside the implementation in `*.test.ts`. Run a file with `pnpm exec vitest run <path>`. Cover denied access and invalid inputs where relevant.
- Put database cases in `tests/integration/`. Run `pnpm test:integration` for isolated persistence checks, including SQLite and D1.
- Put browser flows in `tests/e2e/*.spec.ts`. Run `pnpm test:e2e <path>`.
- Run `pnpm validate` for routine checks. Run affected integration and browser suites separately. For cross-cutting changes, also run `pnpm build` to check the Node build. Use `pnpm test:package` for installed package and plugin contracts. See [testing](docs/development/testing.md) for runtime coverage.

## Documentation

- Update affected docs and examples with the change. Write public pages in `docs/public/` in the product that owns the feature. Keep internal procedures out of public artifacts.
- Give each page one primary purpose. Walk learners through a visible result, solve a task, describe a contract for lookup, or explain why something works. Link related pages.
- Address the reader directly. Use sentence case, exact names and working examples. Show how to verify procedures. Avoid bold in callouts.
- Follow nearby frontmatter and register listed pages in `docs/public/docs.json`. Keep Fields at the top level and editing tasks in Guides. Keep group IDs stable when extending navigation.
- Hosted availability and pricing are independent. Use `plan: pro` only when the main feature requires Pro. Explain partial limits inline.
- Run `pnpm reference:build` and `pnpm reference:check`. Never edit generated files by hand. With both references rebuilt, run `npm run validate:local` in the website and check navigation, availability and exports. The default website check uses the previous release archive.

## Git and releases

- Keep independent changes in separate PRs. Update the changelog and outstanding work when affected. External contributors should [open issues](CONTRIBUTING.md).
- Follow [RELEASE.md](RELEASE.md) when preparing, publishing or recovering a release. Obtain explicit approval before publishing packages, pushing release tags or deploying to production.
- Obtain explicit approval for the exact live GitHub App and settings before changing grants, subscriptions, callbacks, credentials or installations. Follow the [GitHub App guidance](docs/development/authentication.md#github-app-registration).
