# Agent rules

Keep changes focused and communicate in concise, plain language.

## Architecture and code

- Read `ARCHITECTURE.md` before changing system boundaries or invariants. Record cross-cutting decisions and their rationale there. Comment on non-obvious intent, constraints, and contracts.
- Put routing, loaders, guards, search validation, and pending/error boundaries in `src/routes`. Put product UI and client-side feature logic in `src/features/<domain>`, reusable cross-feature UI in `src/components`, client fetchers and queries in `src/client`, and request parsers in `src/shared/requests`.
- Keep API handlers thin. Put validation, permissions, and database behavior in server services. Runtime Drizzle imports belong in `src/server/db` and `src/server/auth` (test fixtures excepted).
- Prefer small functions, clear names, explicit boundary types and failures, and simple control flow. Normalize loose inputs at module boundaries. Use top-level type imports, verify external contracts, and limit and explain any unavoidable `any`.
- Reuse established patterns and keep configuration controls data-driven. Remove the old pattern when replacing it, and ask before removing intentional behavior. Preserve compatibility for released installations and provide forward migrations for persisted changes that require them.

## Interface

- Check existing components and the [shadcn registry](https://ui.shadcn.com/) first. Keep feature folders in `src/features` and `src/components/ui` for registry primitives. Preserve primitive styles unless an official pattern or the user calls for a change. Adapt shadcn blocks to thin routes, feature components, and explicit state flow. Add shared layouts for real reuse or route boundaries and name them for the route or domain.
- Use medium-weight headings and `text-base` for section headings. Use 32px controls in headers and section toolbars, including icon buttons. Use small controls for individual records, input-group sizes for input actions, and `SearchInput` for leading-icon searches.
- Use text-only, borderless empty states with a medium-weight title, muted description, and small actions. Use primary setup actions and outline actions for clearing or retrying. Keep copy direct. Show repository names and owner avatars in recent project shortcuts.
- Reuse `AccountMenu` with identity, then Admin when authorized, Account and Help, then Sign out. Open About from the header or repository sidebar logo.
- Render known content immediately. Match skeletons to the loaded layout and show localized busy or error feedback. Disable controls while values or permissions are unknown, retain existing data during refreshes, and reveal independent sections separately. Name loading regions and hide decorative placeholders from assistive technology. Verify route fallbacks and slow, failed, and cached reads on desktop and mobile.
- Use the shadcn Spinner for pending button actions. Keep labels and leading icons stable, put the spinner at the end or in place of an icon-only button's icon, and expose `aria-busy`.
- Give each action one error-notification owner. Use `FieldError` for input validation, `notifyError` / `withErrorNotification` for discrete failures, and inline retry for failed reads. Keep table headers and existing data visible. Show empty states for confirmed empty data. Reserve banners for consequential conditions. Localize user-facing copy, use semantic styles for errors, and log server failures as structured events. Treat disconnects as cancellations.

## Testing and releases

- Cover behavior changes with focused tests, including permission, persistence, and public API edge cases. Fix failures or update stale expectations with a reason. Start with targeted checks, then run `pnpm typecheck`, `pnpm test`, and `pnpm build` for cross-cutting changes.
- Open one PR per independent fix. Keep release preparation in its own PR with the changelog and matching package versions. Run CI on a branch when pre-merge CI is needed. After merge, wait for the exact commit's successful `main` CI, then publish via the stable tag. Follow the [release checklist](docs/development/testing.md#publishing-a-release).
- Get explicit approval for the exact live GitHub App and settings before changing grants, subscriptions, callbacks, credentials, or installations. Keep default grants minimal. Compare requested permissions with installation grants, document effects and deployed-code compatibility, and validate on a dedicated non-production App first.

## Documentation

- Use sentence-case headings and avoid bold in callouts. Update relevant docs, examples, the changelog, and the unresolved work in `TODO.md` with the change. Keep temporary notes in `.tmp/`, issues, or temporary branches.
- Use `README.md` for setup and `ARCHITECTURE.md` for decisions. Start docs at `docs/index.md`. Put product invariants in `docs/features/`, public contracts in `docs/api/`, and engineering workflows in `docs/development/`. Keep OpenAPI for validated, stable external contracts.
- Write public pages and navigation in the owning product repository's `docs/public/`. Keep Fields at the top level, editing tasks in Guides, and implementation details in development docs.
- Give pages `title` and `description` frontmatter. Treat the description as metadata and write any introduction in the body. Use `availability: hosted` for hosted-only features, including Free. Use `plan: pro` when the page's primary feature requires Pro. Explain partial hosted or paid requirements at the relevant section. Set Pro status from the feature requirements.
- Give navigation groups stable, unique IDs and use identical properties when extending a group. Verify slugs resolve and add new public pages to the owning `docs/public/docs.json` unless intentionally unlisted.
- Regenerate public reference and website docs from source. Run `pnpm reference:build` in both product repos, `pnpm reference:check` in core, then `npm test` and `npm run build` in the website.
