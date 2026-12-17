---
title: How it works
description: Branches, configuration, drafts, saving, publishing, access and caching in Pages CMS.
---

Your content lives in your GitHub repository. Pages CMS edits it, and your existing deployment publishes it.

## Branches and configuration

A project is one GitHub repository. You work on one branch at a time, and each branch has its own `.pages.yml`, so you can try a configuration change on a branch before merging it.

`.pages.yml` describes files that already exist: which ones are editable, their fields, and where media goes. It doesn't change how your site is built. See [Configuration](/docs/configuration/).

## Saving

- **Drafts.** Unsaved changes stay in your browser, so a closed tab doesn't lose work. Nobody else sees them.
- **Saves.** Each save is one commit to the current branch.
- **Conflicts.** If someone else changed the file since you opened it, Pages CMS shows both versions field by field and you choose before saving. Nothing is overwritten.

## Publishing

Pages CMS commits your changes to GitHub. If your host rebuilds on every push to the production branch, a save there goes live when the build finishes. To deploy on demand, add an [action](/docs/configuration/actions/).

To check a deployment, find the commit on GitHub and match its hash to the build on [Vercel](/docs/publishing/vercel/), [GitHub Pages](/docs/publishing/github-pages/), [Cloudflare Pages](/docs/publishing/cloudflare-pages/) or [Netlify](/docs/publishing/netlify/).

## People

- **Managers** sign in with GitHub and have write access to the repository. They can do everything: edit, change the configuration, invite people and run actions.
- **Collaborators** are invited by email and don't need a GitHub account. They can edit the content and media exposed by `.pages.yml` and run its configured actions. Their saves are committed through the GitHub App.

On hosted Pro projects, [roles](/docs/guides/roles/) can limit collaborators further.

### Profile pictures

Choose a JPEG, PNG or WebP file up to 5 MB in your account settings. Your browser crops the center to a square and compresses the picture before saving it. Pages CMS stores the small copy in the application database. If you remove your picture, your account shows a generated gradient.

## Add a README badge

Give editors a shortcut to the project. Replace `OWNER` and `REPO` with the GitHub owner and repository name, then add this Markdown to your README.

```markdown
[![Edit with Pages CMS](https://pagescms.org/assets/edit-with-pages-cms.svg)](https://app.pagescms.org/github/OWNER/REPO)
```

The link opens the project in Pages CMS. Existing access rules still apply. If you self-host, replace `https://app.pagescms.org` with your own app URL.

## Caching

Pages CMS caches file listings and content from GitHub. Webhooks keep the cache current on every push, and Pages CMS rechecks periodically. GitHub always holds the real data. If something looks stale, enable [`settings.cache`](/docs/configuration/settings/) to clear it from the **Cache** page.
