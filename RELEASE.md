# Releasing Pages CMS

The [release workflow](.github/workflows/release.yml) publishes both npm packages when you push a stable version tag. Obtain explicit approval for the target and version before pushing it.

## Prepare the release

1. Merge verified fixes into `main`. Run the [CI workflow](.github/workflows/ci.yml) manually on a branch if you need pre-merge checks.
2. Open a separate release PR. Finalize the changelog, update both package manifests and the version in `packages/create-pagescms/create.mjs`, then run `pnpm reference:build`. Review and commit the generated changes.
3. After merge, wait for successful CI on the exact `main` commit you intend to tag.

## Review release notes

Write the release notes in `CHANGELOG.md` under `## X.Y.Z - YYYY-MM-DD`. Use `###` for subsections. Lead with what users can do, include upgrade steps and distinguish optional or pending Hosted features. Use absolute links so they work on GitHub and Discord.

Preview the exact text with `node scripts/release-notes.mjs X.Y.Z` in the release PR. The tag workflow checks for a single nonempty section before publishing either package. GitHub uses that section as the release body and Discord uses the published body.

## Publish and verify

Push the approved tag in `X.Y.Z` format on that commit. The workflow reuses the tested artifacts from that commit's CI run when available. Otherwise it runs CI and packs both packages again.

Verify that `npm view pagescms version` and `npm view create-pagescms version` both return the intended version. Check the GitHub Release and Discord announcement.

## Recover an interrupted release

Both npm packages use the GitHub Actions trusted publisher `hunvreus/pagescms`, workflow `release.yml`, with direct publishing enabled. If publishing is interrupted, rerun the failed jobs on the same Actions run to reuse the selected tarballs. If those artifacts are gone, rerun all jobs to repeat artifact selection. The workflow accepts an already-published version only when its tarball integrity matches.

The last job announces the GitHub Release in Discord. Create an incoming webhook for `#pagescms-updates` and save its URL as the repository's `DISCORD_WEBHOOK_URL` Actions secret. If Discord rejects the announcement, rerun the failed job after correcting the webhook.

To announce an existing release, open **Actions → Publish npm packages → Run workflow** and enter the published release tag. A manual run only sends the Discord announcement.
