# Pages CMS core

- Core must work independently of hosted. Expose generic extension contracts and keep provider implementations and paid behavior in hosted.
- Preserve compatibility for released installations. Include forward migrations for persisted changes when needed.
- Read [ARCHITECTURE.md](ARCHITECTURE.md) before changing boundaries. Record only consequential or surprising decisions and their rationale. Keep the description current.
- See [contributing](CONTRIBUTING.md) for code and test conventions, [interface](docs/development/interface.md) for UI work and [writing](docs/development/writing.md) for public docs.
- Start with focused tests. Use `pnpm test` for unit tests and `pnpm validate` for broader checks. Follow the [release checklist](docs/development/testing.md#publishing-a-release) for publishing.
- Obtain explicit approval before publishing packages, pushing release tags or deploying to production.
- Get explicit approval for the exact live GitHub App and settings before changing grants, subscriptions, callbacks, credentials, or installations. Keep default grants minimal. Compare requested permissions with installation grants, document effects and deployed-code compatibility, and validate on a dedicated non-production App first.
