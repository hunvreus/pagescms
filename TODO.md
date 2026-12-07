# TODO

## Next release

- Update the lint dependency chains that resolve vulnerable versions of `cross-spawn` and `minimatch`. Verify that the full dependency audit passes ([cross-spawn advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m), [minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249)).
- Align activity visibility across Overview, action history, REST and MCP. Within a repository and branch they can access, collaborators with no role or an unrestricted role should see everyone’s content, media and action activity. For restricted roles, map each event to the items it reveals and show it only when the role has access to those items. Cover actions on restricted entries, moves between visible and hidden paths, and deleted items. Preserve manager-only access to collaborator and permission changes. Ensure a stale workflow row cannot claim an unrelated run ([#459](https://github.com/hunvreus/pagescms/issues/459)).
- Reproduce GitHub sign-in after an account is recreated and intermittent repository access on the hosted app. Verify recovery without weakening account or repository identity checks ([#467](https://github.com/hunvreus/pagescms/issues/467), [#447](https://github.com/hunvreus/pagescms/issues/447), [#394](https://github.com/hunvreus/pagescms/issues/394)).
- Reproduce cold loads on the reported large collections, including the 1,818-article case. Compare the default read path with `large: true` and verify that reference-heavy collections load without a gateway timeout ([#471](https://github.com/hunvreus/pagescms/issues/471), [#423](https://github.com/hunvreus/pagescms/issues/423), [#310](https://github.com/hunvreus/pagescms/issues/310)).
- Preserve date precision and the original UTC offset when unrelated fields are saved. Decide which timezone to use for deliberate date-time edits ([#247](https://github.com/hunvreus/pagescms/issues/247)), including browser/server differences and daylight-saving transitions. Keep date-only values calendar dates.

## Release

- Rehearse a clean install, GitHub App setup, sign-in, invitations and editing on public and private repositories. Include default and custom CLI output paths. Check the CI package artifacts, provider failures and tester acceptance before tagging stable.
- Run hosted package-consumer checks in CI and validate a packaged build on native Windows.
- Run standalone and third-party plugin acceptance on Node and Workers. Cover mounted routes, auth and schema extensions, denied permissions, account lifecycle hooks and configuration editors with retained drafts and concurrent changes.
- Decide whether loss of an inviter’s personal GitHub access should revoke existing collaborator grants.
- Before production, check remaining directory refresh and manual cache operations for lookups by repository address where an admitted repository ID is available.

## Performance and caching

- Compare warm reads, ordinary saves, node collections, colocated media, large pushes and concurrent instances on matched workloads. Record upstream requests, database writes and p50/p95 latency. Use the results to prioritize repeated identity lookups, branch admission and directory reads while preserving collaborator authorization and provider invalidation.
- Evaluate resumable cold rebuilds for large collections on Workers Free. Pin a rebuild to one commit, save progress across requests and publish the complete listing atomically. Measure CPU, subrequests and final parsing on the reported collection before choosing a batch size.
- Measure authenticated navigation and editor readiness on staging and Vercel with public and private repositories, cold starts, large branch lists and GitHub image delivery. Measure Workers Free CPU on cold and warm requests, including the configuration webhook.
- Set CI render-time budgets from repeated production-build benchmarks. Extend fixture coverage beyond media to collection loading, large entry editing, search and save.
- Measure the payload and CPU cost of retrieving unchanged GitHub collections via GraphQL, additional reads for parent-positioned locale folders and cold configuration parsing under isolate churn. Include configurations above the two-million-character in-memory cache limit.
- Review ownership and invalidation of process-local caches before consolidating them. Compare the cost of loading configuration with admission on shared and separate databases.
- Monitor Node collaborator reads and preference writes for recurring SQLite contention after enabling the busy timeout.
- Measure duplicate GitHub commit checks when several media folders on the same branch need a refresh. If frequent, share one in-flight check per repository and branch across Workers using an expiring database lease. Keep fresh folder reads lock-free. Test that a move webhook arriving mid-refresh prevents an older result from restoring the file at its old path.

## Media

- Measure time to the first usable media view on deployed public and private repositories. Profile transfer, sorting and persistence before claiming support for 100,000-file folders.
- Run the media provider conformance suite against a disposable live S3-compatible bucket.
- Investigate folder renames for media and colocated entries, including content references, collisions, partial failures and concurrent edits. Define when an entry must be saved before adding colocated media.
- Evaluate operator-defined upload limits below the 20 MB per-file maximum. Improve HTTP 413 handling for Git media uploads and large collection responses on [Vercel and Netlify](docs/development/testing.md#vercel-and-netlify).
- Evaluate image optimization and provider-specific delivery URL transformations. Before enabling a processor, design durable version-keyed derivatives and measure cost and latency.

## Editing and localization

- Compare HTTP/2 and HTTP/3 in Safari on an idle hosted editor to isolate the initial save delay reported in [#499](https://github.com/hunvreus/pagescms/issues/499).

- Diagnose the link-text editing regression in Basecoat alert snippets before upgrading the pinned TipTap version in Pages CMS and the editor together.
- Make draft recovery available from the setup screen when the branch configuration is missing or invalid. Reuse account-scoped download and revision-checked discard.
- Check reopening an expired entry query while its draft session keeps the original snapshot. Preserve conflict detection. Evaluate richer text comparisons and list merges only with stable item identities.
- Profile large sortable object lists. Measure per-keystroke dirty checks, row updates and variable-height virtualization while preserving edit state.
- Port third-party custom editors and test keyboard, read-only and collection-display behavior with real content.
- Design remote select/reference option sources and optional object-preserving writes. Define authentication, search, pagination, offline labels and validation.
- Add MDX-expression adapters, evaluate embed registration and extend editable links to mixed block content. Preserve unsupported syntax in source editing.
- Explore translation comparison views and independently named translation groups. Benchmark content previews separately from translation editing.
- Define document sessions and evaluate Yjs with Durable Objects or WebSockets for collaborative editing.

## Authentication, storage and extensions

- After this release, revisit plugin extensions to core pages when a second page needs them. For Collaborators, core would own the list, invite form and endpoint, while hosted supplies role fields and saves assignments before membership activation. Keep full-page replacement explicit.

- Support expiring GitHub App user tokens. Renew before expiry, save rotated credentials atomically across concurrent requests and request sign-in if renewal fails. Also review recovery for installation tokens revoked before expiry.
- Design read-only workspaces for GitHub users with read access and no push access. Cover discovery, editing controls and server-side enforcement.
- Design additional forge adapters, scoped source configuration and discovery, including nested repository paths, source links and optional workflows. Define branch rename reconciliation using stable repository identity.
- Evaluate exporting JSON Schema from the configuration validator. Verify recursive schemas, portable build imports and representative configurations.
- Before removing Drizzle from Better Auth, account for plugin-provided schemas, atomic sign-in code and rate-limit operations on SQLite/D1, and the exported SQL contracts of `revokeCollaborators` and `repositoryIdExpression`.
- Review indirect TanStack Start dependencies and how packages declare worker-first routes for plugins mounted outside the standard API paths.
