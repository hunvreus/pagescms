# Pages CMS core

## Architecture and code

- Read [ARCHITECTURE.md](ARCHITECTURE.md) before changing subsystem boundaries. Record consequential or surprising decisions and their rationale there.
- Core must work independently of hosted. Expose generic extension contracts. Keep paid behavior and hosted providers in hosted.
- Keep routes thin. Put routing and loaders in `src/routes`, domain UI in `src/features`, reusable UI in `src/components`, client queries in `src/client` and shared request parsers in `src/shared/requests`.
- Enforce permissions and database behavior in server services. Confine runtime Drizzle imports to `src/server/db` and `src/server/auth` outside test fixtures.
- Follow nearby implementations. Validate external inputs, use explicit boundary types and top-level type imports, and explain unavoidable `any`. Remove superseded code. Preserve released contracts and add forward migrations for persisted changes.
- For UI work, follow the [interface conventions](docs/development/interface.md). Check existing primitives first. Preserve loaded data, localize feedback and test slow and failed reads on desktop and mobile.

## Testing

- Cover changed behavior at the narrowest useful level. For bugs, reproduce the failure in a regression test. Reuse nearby fixtures and run every changed test.
- Put Vitest cases beside the implementation in `*.test.ts`. Run a file with `pnpm exec vitest run <path>`. Cover denied access and invalid inputs where relevant.
- Put database cases in `tests/integration/`. Run `pnpm test:integration` for isolated persistence checks, including SQLite and D1.
- Put browser flows in `tests/e2e/*.spec.ts`. Run `pnpm test:e2e <path>`.
- Run `pnpm validate` for routine checks. Run affected integration and browser suites separately. Use `pnpm build` for the Node build and `pnpm test:package` for installed package and plugin contracts. See [testing](docs/development/testing.md) for runtime coverage.

## Documentation

- Update affected docs and examples with the change. Write public pages in `docs/public/` in the product that owns the feature. Keep internal procedures out of public artifacts.
- Give each page one primary purpose. Walk learners through a visible result, solve a task, describe a contract for lookup, or explain why something works. Link related pages.
- Address the reader directly. Use sentence case, exact names and working examples. Show how to verify procedures. Avoid bold in callouts.
- Set `title` and `description` in frontmatter. Write the introduction separately. Mark hosted-only pages with `availability: hosted`, including free features. Use `plan: pro` only when the primary feature requires Pro. Explain partial limits inline.
- Register listed pages in `docs/public/docs.json`. Keep Fields at the top level and editing tasks in Guides. Use stable group IDs and match the parent and properties when extending a group.
- Run `pnpm reference:build` and `pnpm reference:check`. Never edit generated files by hand. Verify navigation, availability and exports in the website using both rebuilt references.

## Git and releases

- Keep independent changes in separate PRs. Update the changelog and outstanding work when affected. External contributors should [open issues](CONTRIBUTING.md).
- Follow [RELEASE.md](RELEASE.md) when preparing, publishing or recovering a release. Obtain explicit approval before publishing packages, pushing release tags or deploying to production.
- Obtain explicit approval for the exact live GitHub App and settings before changing grants, subscriptions, callbacks, credentials or installations. Follow the [GitHub App guidance](docs/development/authentication.md#github-app-registration).
