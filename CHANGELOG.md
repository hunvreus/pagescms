# Changelog

## 3.13.0 - 2027-01-02

Custom values for select fields

### What’s new

- Let editors choose from suggested values or enter their own text. Set `options.allowCreate: true` on a [select field](https://pagescms.org/docs/configuration/fields/select/). It works with both single and multiple selection.

### What’s fixed

- GitHub and Google sign-in preserve branch names containing slashes ([#578](https://github.com/hunvreus/pagescms/issues/578)).
- Media picker placeholders stay visible while files load in dark mode.

### How to upgrade

Update `pagescms` to `3.13.0`. No database migration is required from 3.12.0. Existing select fields keep their current behavior unless you enable `allowCreate`.

## 3.12.0 - 2026-12-29

Open published pages in Pages CMS

### What’s new

- On Hosted Free and Pro, copy the script from **Admin → Website** into your site’s shared layout. Add `#admin` to a published URL and choose **Edit this page** to open the matching entry.
- Plugins can resolve website paths with `pagescms/shared/site` and limit how many entries `readCollection` checks.

### What’s changed

- The Hosted admin menu now includes files and collections with a `site.path` by default. Set `site.menu: false` to exclude one.

### How to upgrade

Update `pagescms` to `3.12.0`. No database migrations are required from 3.11.0. For setup instructions, see the [admin menu guide](https://pagescms.org/docs/guides/admin-menu/).

## 3.11.0 - 2026-12-29

Edit and sort tables in rich-text fields

### What’s new

- Add a row or column with the **+** buttons along the edges of a table.
- Right-click a cell or press **Shift+F10** to move rows and columns, align columns or sort by a column. Sorting keeps the header in place.
- Drag across cells to select a range. A single outline shows which cells are selected.

### How to upgrade

Update `pagescms` to `3.11.0`. No configuration changes or database migrations are required from 3.10.0.

## 3.10.0 - 2026-12-28

Open the saved page from the editor

### What’s new

- Open the corresponding page on your website from a file or collection entry. Links use saved values, so editing a slug won’t change the destination until you save.
- Choose a different website URL for each branch. Use filenames, locales or saved fields in page paths.
- Plugins can add entry actions and show a panel beside the editor. On smaller screens, switch between the form and the panel.

### What’s changed

- Collapse the sidebar from the desktop header to give the editor more room.

### How to upgrade

Update `pagescms` to `3.10.0`. No database migration is required from 3.9.2. To enable links, set `settings.site.url` and add `site.path` to the files or collections you want to link. See [Website URLs](https://pagescms.org/docs/configuration/settings/#website-urls).

## 3.9.2 - 2026-12-27

Clearer validation messages and a Safari fix after deployments

### What’s fixed

- Field errors now appear without internal paths like `sections.0.title`. Custom validation messages keep their wording. When a field isn’t visible, the error shows its location using labels and item numbers. [#561](https://github.com/hunvreus/pagescms/issues/561)
- Opening an entry in Safari after a deployment could show “Could not start the app”. The Cloudflare and Node servers now return an uncached 404 for missing scripts so the app can reload the current version. [#557](https://github.com/hunvreus/pagescms/issues/557)

### How to upgrade

If you use [Pages CMS Hosted](https://app.pagescms.org), no action is needed. If you self-host, update `pagescms` to `3.9.2`, rebuild and redeploy. No database migration or configuration change is required from 3.9.1.

## 3.9.1 - 2026-12-27

Fix intermittent API failures after a cold start

### What’s fixed

- Opening a repository or saving a file could fail if the server handled an `OPTIONS` request first. API routes now work regardless of which request arrives first. [#565](https://github.com/hunvreus/pagescms/issues/565)

### How to upgrade

If you use [Pages CMS Hosted](https://app.pagescms.org), no action is needed. If you self-host, update `pagescms` to `3.9.1`, rebuild and redeploy. No database migration or configuration change is required from 3.9.0.

## 3.9.0 - 2026-12-26

Move files in bulk and replace images in place

### What’s new

- Select several files in the media library to move or delete them together. Shift-click to select a range, or use the toolbar checkbox to select the current page.
- Choose **Replace** to swap an image or file without changing its position, even when the list is full. You can also drop a file onto a single-image or single-file field.

### What’s changed

- Grid and list views share the same selection controls in the library and media pickers. If a batch stops partway through, unfinished files stay selected for retry.
- Dropping files onto a list appends them. If the batch exceeds the remaining slots, Pages CMS checks the limit before uploading anything.

### What’s fixed

- Reordering images keeps their thumbnails loaded. A slow upload can no longer overwrite a newer choice in a single-image field.
- Renaming a selected file keeps the selection on that file, even if another file takes its original name.

### How to upgrade

If you use [Pages CMS Hosted](https://app.pagescms.org), no action is needed. If you self-host, update `pagescms` to `3.9.0`, rebuild and redeploy. No database migration is required from 3.8.1.

## 3.8.1 - 2026-12-24

Keep editing after a configuration change

### What’s changed

- The setup and migration guides explain when to use `merge: true` to preserve existing metadata and how Docker handles migrations.

### What’s fixed

- Changing field settings, such as enabling embeds, could block editing if you had a local draft. The editor now opens the saved entry. Use **Draft** to download or discard the previous draft, even after saving new edits.

### How to upgrade

If you use [Pages CMS Hosted](https://app.pagescms.org), no action is needed. If you self-host, update `pagescms` to `3.8.1`, rebuild and redeploy. No database migration is required from 3.8.0.

## 3.8.0 - 2026-12-23

### Added

- Enable embeds per rich-text field for YouTube, Vimeo, Spotify, OpenStreetMap and custom HTTPS hosts. Paste a link or type `/embed`. Set `autoLoad: false` to require a click before loading previews ([#274](https://github.com/hunvreus/pagescms/issues/274)).
- Cancel the remaining files in a batch from the upload notification ([#487](https://github.com/hunvreus/pagescms/issues/487)).
- Use `{basename}` in collection references to store the filename stem or bundle folder ([#508](https://github.com/hunvreus/pagescms/issues/508)).
- Collapse a single object field with an optional summary. Invalid fields open automatically ([#256](https://github.com/hunvreus/pagescms/issues/256)).
- Pick a color or enter HEX, RGB, HSL, HSV, OKLCH or OKLAB values with the new `color` field. Enable opacity and preset swatches per field ([#445](https://github.com/hunvreus/pagescms/issues/445)).

### Fixed

- Preserve existing iframes during unrelated visual edits to Markdown and HTML ([#482](https://github.com/hunvreus/pagescms/issues/482)).

## 3.7.0 - 2026-12-23

### Added

- Insert rows above or below a list item and duplicate an item from its actions menu ([#397](https://github.com/hunvreus/pagescms/issues/397), [discussion #434](https://github.com/hunvreus/pagescms/discussions/434)).
- Set `view.checkChildren: true` to hide expand arrows on empty folders and node pages in tree views ([#474](https://github.com/hunvreus/pagescms/issues/474)).
- Include a Dockerfile and Docker Compose setup with persistent SQLite storage in new Node.js projects ([discussion #450](https://github.com/hunvreus/pagescms/discussions/450)).

### Fixed

- Dismiss the rich-text slash menu when the image picker opens ([#546](https://github.com/hunvreus/pagescms/issues/546)).

## 3.6.0 - 2026-12-21

Image previews, draft recovery and GitHub access fixes

### What’s new

- Added optional image optimization for GitHub images in lists, media grids, image fields and rich text
- Added a **Load original image** option when a preview fails
- Added **Check access** and **Download draft** when a save is blocked by repository permissions

### What’s changed

- Kept unsaved edits and conflict reviews open when GitHub access changes
- Stopped removing repositories from Recently visited on temporary GitHub failures
- Improved error messages for missing GitHub App access, expired credentials and rate limits
- Added batch permission checks and image preview presets for plugins

### What’s fixed

- Fixed an account switch when linking GitHub from Settings or a site template ([#394](https://github.com/hunvreus/pagescms/issues/394))
- Fixed collaborator access checks after renaming or transferring a repository
- Fixed the GitHub loading placeholder in Settings
- Removed test helpers and generated translation catalogs from the npm package

### How to upgrade

Update `pagescms` to `3.6.0` and redeploy. No database migration is needed from 3.5.0.

[Image previews](https://github.com/hunvreus/pagescms/blob/3.6.0/docs/public/self-hosting/environment-variables.md#image-previews) are optional and disabled by default.

## 3.5.0 - 2026-12-19

### Added

- Set `options.timezone` on a date and time field to share one clock across editors. Check skipped and repeated local times before saving. [#247](https://github.com/hunvreus/pagescms/issues/247)
- Reference fields can select rows from JSON and YAML files with `list: true` using a unique row value. [#311](https://github.com/hunvreus/pagescms/issues/311)
- Deployment plugins can mount a session-aware root component, schedule background work and observe successful account creation, content saves and collaborator invitations.

### Fixed

- Preserve date offsets, seconds and fractional precision when other fields change. Stop populating missing dates on existing entries. New date defaults use UTC unless a timezone is configured.
- Show the filename when editing collection entries with `filename.field: true`. Save filename and content changes in a single commit. [#509](https://github.com/hunvreus/pagescms/issues/509)
- Avoid an extra session request when you confirm your profile or save changes to it.
- Load the Admin dashboard only when selected. Hovering over or focusing Admin in the account menu no longer starts dashboard queries.
- Speed up Admin lists by indexing their sort order and checking GitHub connections and collaborator counts only for the displayed rows. Apply the database migration when upgrading.
- Avoid loading the full directory inventory when clearing the content cache.

### Changed

- Move **Import…** into the configuration menu once you have a draft or a saved configuration.

## 3.4.1 - 2026-12-18

### Changed

- Start loading the dashboard as soon as account checks pass. Keep the project picker usable while GitHub loads the repository list.
- Reduce database reads on saves and media requests. Skip media listings for empty fields until the picker opens.
- Reuse the GitHub profile already fetched during sign-in when it matches the linked account.
- Start the next batch of files in large collections as soon as either GitHub request finishes.
- Parse the saved document once and reuse branch configuration checks for collaborator writes.
- Prepare collection view fields once per listing.
- Make new repositories private by default. Turn off **Make this repository private** to create a public repository.
- Use a shared layout with compact headings and small buttons for configuration and template setup.

### Fixed

- Keep uploaded profile pictures out of session cookies so a large picture cannot prevent sign-in. The database migration preserves existing uploads and leaves linked provider pictures unchanged.
- Switch languages from the editor header for entries that store translations in fields. [#527](https://github.com/hunvreus/pagescms/issues/527)
- Translate the editor breadcrumb using the interface language. [#528](https://github.com/hunvreus/pagescms/issues/528)

## 3.4.0 - 2026-12-16

### Added

- Add migration guides for six CMSs and publishing guides for Vercel, GitHub Pages, Cloudflare Pages and Netlify.
- Import Decap CMS and Sveltia CMS YAML into a configuration draft. Preserve singletons, galleries, file deletion restrictions and front matter formats. Validate field names and identifiers and flag settings that need review.
- Configure existing sites with the Pages CMS agent skill and link to a project with a README badge.

### Changed

- Show small illustrations on empty project, configuration and media pages. Clarify what installing the GitHub App lets you do.

### Fixed

- Distinguish session check failures from missing application files and offer a new email code when verification is interrupted. Restore sign-in controls after a stalled email request.
- Show localized email sign-in limits and refresh the countdown when you return to the tab.
- Stop waiting indefinitely for projects to load and offer a retry while keeping available results visible. Offer GitHub reconnection when credentials expire.
- Allow up to ten minutes to finish GitHub or Google sign-in. Previously, the browser cookie expired after five minutes even though the sign-in request was still valid.

### Security

- Update cross-spawn, minimatch and ws in the development toolchain to address dependency advisories.

## 3.3.0 - 2026-12-15

### Added

- Choose from 12 blog and documentation templates in Projects. Links such as `/?template=astro-blog` open the creation dialog with a template selected after sign-in and GitHub setup. Choose a public or private repository and see name and permission issues before creating it.

### Fixed

- Show a consistent gradient when a profile picture is missing or fails to load.

## 3.2.2 - 2026-12-14

### Added

- Add setup guides and tested configuration examples for eleven site frameworks.

### Changed

- Show initials when a user has no profile image.

### Fixed

- Refresh expired GitHub user tokens and offer reconnection when a new sign-in grant is needed. ([#511](https://github.com/hunvreus/pagescms/issues/511))
- Highlight only the invalid nested field and its message when validating entries. ([#515](https://github.com/hunvreus/pagescms/issues/515))

## 3.2.1 - 2026-12-11

### Fixed

- Recover email sign-in when verification succeeded and the browser can still use the new session. ([#483](https://github.com/hunvreus/pagescms/issues/483))

## 3.2.0 - 2026-12-07

### Added

- Field descriptions support inline bold, italics, code, and HTTPS links. ([#473](https://github.com/hunvreus/pagescms/issues/473))

### Changed

- Allow storage providers to serve authenticated previews directly from their own origin.
- Disable move and rename for files beyond the storage provider’s copy limit.
- Retry individual multipart upload parts after temporary failures, including S3 idle timeouts. Only offer to recreate a file when storage confirms it was deleted.
- Direct multipart uploads can renew part URLs as they go and recheck replace permission before publishing.

### Fixed

- Retry an existing entry save once if the browser loses the connection before a response arrives. ([#499](https://github.com/hunvreus/pagescms/issues/499))
- Clear repository activity when GitHub reports that a repository was disconnected or the Pages CMS app was uninstalled.
- Show the email sign-in focus outline around the active digit only.
- Use compact controls on configuration setup.

## 3.1.0 - 2026-12-06

### Added

- Deployment plugins can add UI to named onboarding, dashboard and repository placements and grant selected repository members access to a plugin page under Admin.

### Fixed

- Update DOMPurify and the Cloudflare tooling to use patched dependencies for rich-text sanitization and WebSocket connections.

- Keep onboarding and repository pages usable when an optional plugin fails to load. Optional profile preferences no longer delay Continue.

- Clear image alternative text when requested.

- Let direct media uploads use the storage provider’s size limit. Thanks to [@degun](https://github.com/degun) for [identifying the premature 20 MB check](https://github.com/hunvreus/pagescms/pull/484).

- Fix media browsing and download links in GitHub repositories that use SHA-256. Thanks to [@adamchodera](https://github.com/adamchodera) for [diagnosing the issue](https://github.com/hunvreus/pagescms/issues/485) and [proposing the fix](https://github.com/hunvreus/pagescms/pull/486).

- Keep shared sign-in services available across Cloudflare Worker requests when the first request finishes during initialization.

- Return to the full dashboard URL after sign-in, including its query parameters.

### Upgrade notes

- Six package imports have been removed. Plugins importing any of these paths must update before upgrading. The modules remain in core for internal use.
  - `pagescms/deployment/builtins/resend-email.server`
  - `pagescms/shared/application-operations`
  - `pagescms/lib/collaborator-key`
  - `pagescms/components/option-combobox`
  - `pagescms/lib/repository`
  - `pagescms/components/settings-loading`
- When upgrading a running 3.0.1 deployment, stop or replace every old application instance before applying the migration that drops `collaborator_invite`. The updated app works with both schemas. For a stopped instance, migrate before starting the updated app.

## 3.0.1 - 2026-12-02

### Fixed

- Save the exact GitHub run ID when starting or rerunning an action. Old history rows with no run ID show Run status unavailable and can no longer claim an unrelated run. ([#459](https://github.com/hunvreus/pagescms/issues/459))

- Download or discard local drafts from Overview or the page-not-found screen for an entry that was moved or deleted. ([#476](https://github.com/hunvreus/pagescms/issues/476))

- Collection tables show the configured `name` field and use filenames for the built-in Name column. ([#475](https://github.com/hunvreus/pagescms/issues/475), [#477](https://github.com/hunvreus/pagescms/issues/477))

- CI skips pushes that only update development docs or the release workflow. Browser setup retries once after a failed Chromium install.

## 3.0.0 - 2026-12-01

Pages CMS 3.0 is a rewrite. Your `.pages.yml` and content stay as they are; the application, its runtime and its database are new. See the [upgrade guide](https://pagescms.org/docs/self-hosting/upgrading/).

### Added

- Configured action buttons support a custom icon. Overview shortcuts show the action icon before the label and a play icon for Run.

- Show the three most recent runs beside each configured action. Open the history menu to see status, time and who started each run. Repository managers can open the latest 100 runs for that action on the branch.

- Leave a project you were invited to from Shared projects in Account settings.

- Stable Git tags publish the core and starter packages to npm and create a GitHub Release after CI passes.

- Markdown rich-text fields preserve GitHub alert markers when editing quoted content.

- Rich-text fields can preserve Hugo shortcodes and custom template delimiters through visual edits in Markdown and HTML with `options.preserve`.

- Resolve media upload conflicts as each file uploads. Keep both files, replace the existing version with permission, skip a file, or stop the batch. Pasting or dropping multiple images into rich text follows the same rules. If an upload fails, the remaining files still run.

- Duplicate a collection entry into a new editable draft from its row menu or the open entry. Collection creates add a numeric suffix when the filename already exists.

- Set `large: true` on a collection to load large GitHub folders in batches and reuse unchanged file contents during refreshes.

- Collection tables show a loading message in the first placeholder row when entries take longer than three seconds to arrive.

- Collections can set `create.label` to customize the New entry button.

- Move media files from the file menu or by dropping them onto an ancestor folder in the breadcrumb. A notification tracks each move from start to finish. The Media page and file picker share the same toolbar and file views. Dragging files from the desktop highlights the visible media pane and names the receiving folder. Inside a picker folder, the home icon returns to the library root.

- `operations: false` disables creating, renaming, and deleting content in a collection or file.

- Collection filename templates support subfolders for Hugo page bundles and date-based archives. A leading `/` starts the template at the collection root when creating an entry from a subfolder.

- An Admin allowlist for restricting sign-up and sign-in by email, domain, or regular expression. The dashboard displays 10 rules, users and repositories per page in each list.

- **Content localization.** Translate collections and files stored either as one file per language (filename or folder rules) or as language keys inside one file. Editors switch languages, start translations blank or from another language, copy single fields, and see which translations exist.
- **Local drafts.** Unsaved edits are kept in the browser, survive reloads and closed tabs, and can be downloaded or discarded.
- **Conflict review.** When a file changed on GitHub during an edit, editors choose between versions field by field instead of overwriting.
- **Overview page** with quick links, repository activity, unsaved drafts and recently visited content.
- **Cloudflare Workers** runtime with D1, alongside Node.js.
- Experimental Vercel and Netlify project templates and deployment guides use remote libSQL and the standard plugin build and migrations.
- **Plugins.** Deployments register custom fields, server routes, sign-in and email providers, repository pages and account settings in `pagescms.config.ts`, with their own database migrations. Pages CMS can be installed as a package and managed with the `pagescms` CLI.
- `pagescms migrate --remote` applies core and registered plugin migrations to remote Cloudflare D1, including a separate cache database when configured.
- **Interface languages:** English, French, Spanish, Brazilian Portuguese, Simplified Chinese, German and Japanese.
- Google sign-in, alongside GitHub and email codes.
- Rich-text `snippets` and `html` options to insert prepared content and choose which HTML elements stay editable.
- `icon` on collections, files and media libraries; `view.foldersFirst`; `list: true` on single files; `commit.allowCustomMessage`; and an `overview` placement for top-level actions.
- `pnpm setup:github-app` to register and configure the GitHub App.
- The project creator can guide users through dependency installation, GitHub App setup and local database migration, with each step available separately. Guided local migration checks both database URLs before applying migrations.
- `/api/health` readiness endpoint.
- Account profile, preferences and self-service account deletion.

### Changed

- In the Actions table, open a completed run’s menu to run it again with the same inputs.

- File action menus open without locking the media list while browsing large images.

- Core and private plugin writes use the same public-origin policy behind proxies.

- Overview reads draft summaries and recent visits for the current account, provider, repository, and branch.
- Admin user and repository searches match literal substrings, including underscores and percent signs.

- Renaming an entry preserves conflict detection for local drafts. Structured saves preserve empty JSON objects and existing TOML date and time values. Empty GitHub files can be opened for editing.
- Admin session revocation can also revoke credentials managed by deployment plugins. HTML responses disallow framing, and the Node server revalidates the app shell after a deploy.

- Multilingual collections show entries in the selected language.
- Collection warnings identify files whose fields could not be read and can refresh the affected content.

- Collection loading uses the configured columns and the same header, row spacing and horizontal scrolling as the loaded table.
- Filtering a collection keeps matching entries and their controls mounted while you type.
- Repository breadcrumbs stay on one line and put intermediate segments in a menu when space runs short. Collection filters remain available on narrow screens, and search fields use a consistent leading icon.

- Rebuilt as a React single-page application with a Hono API, replacing the Next.js application.
- SQLite, libSQL/Turso or Cloudflare D1 replace PostgreSQL. Disposable cache data can live in a separate database.
- Repository caching follows GitHub webhooks and revision checks, so listings stay current without refetching whole branches.
- The configuration editor validates as you type, offers autocompletion, and shows errors at their source line.
- The rich-text editor has separate Editor and Source modes and keeps custom HTML and component markup intact.
- Configured icons use [Hugeicons](https://hugeicons.com) names instead of Lucide names. Unknown names fall back to a default icon.
- Custom fields are plugins, split into a shared definition and lazily loaded editor and view components. Version 2 fields need a [source port](https://pagescms.org/docs/extending/field-api/#porting-a-version-2-field).
- OAuth tokens are encrypted at rest.
- Vercel rewrites preserve application query parameters and route plugin discovery requests under `/.well-known/` to the API. Netlify and Vercel build for remote libSQL on deployment and support SQLite for local previews.
- The Node development server and source preview accept push webhooks using the same request handling as the standalone Node server.
- New interface built on shadcn/ui.
- Account display name changes are saved explicitly; profile pictures and preferences save on change.

### Fixed

- Keep repository and action dropdowns from locking the page when browsing large media folders. File history and Actions page menus also allow scrolling.

- Restrict collaborators with cancellation permission to their own workflow runs, including when they have linked a GitHub account.
- Restore configured action buttons and workflow dispatch for invited collaborators by default. Hosted roles can restrict Run by action and branch.
- Limit Account settings to installations available through the connected GitHub account.
- List shared projects for Pages CMS collaborators without querying the owner's GitHub repositories. Hide account management for collaborator-only owners and show a retry state at the height of five project rows when loading fails.
- Show configured sidebar action buttons even when the Admin section includes an Actions link.
- Mark invalid branch configuration in the sidebar alongside the Overview setup message.
- Highlight the nearest existing YAML node when a validation error points to a missing property.
- Restore 2.x configuration defaults and aliases for object fields, component types, path slashes, settings, and commit templates.

- Upload errors in the Media page and file picker dismiss automatically.
- The Configuration editor shows the Draft control beside Save.

- Rich-text Markdown preserves literal numbered prefixes such as `1\) First point` through visual edits and saves.

- Media folders refresh against the current GitHub revision after external moves. A move or rename that finds a missing or conflicting file also refreshes the affected folders.

### Removed

- PostgreSQL support.
- The internal `/api/:owner/:repo/...` JSON routes used by the version 2 interface.
- Remote option sources, creatable options, option artwork and object-preserving reference values for `select` and `reference` fields.
