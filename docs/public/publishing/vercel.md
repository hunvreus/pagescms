---
title: Publish to Vercel
description: Save a post on a preview branch, find the matching Vercel deployment and check which files trigger a build in a monorepo.
---

For a site connected through [Vercel’s Git integration](https://vercel.com/docs/deployments/git), start on a branch with preview deployments enabled. You can check a headline change on the built site before merging it.

## Find the project root

Check the repository, production branch and root directory in your Vercel project. Open the same repository in [Pages CMS](/docs/quick-start/) and select your preview branch. Keep `.pages.yml` at the repository root.

For example, if a [Next.js blog](/docs/integrations/nextjs/) reads `content/posts`, the collection path depends on where the app lives.

| Vercel root directory | Collection path in `.pages.yml` |
| --------------------- | ------------------------------- |
| Repository root       | `content/posts`                 |
| `apps/web`            | `apps/web/content/posts`        |

## Preview and publish

1. Change a post title in Pages CMS and choose **Save**. Open the commit on GitHub and check the path and branch.
2. Open **Deployments** in the Vercel project. Select the preview matching that commit. Check the headline on both the post and the blog index.
3. Merge the reviewed change into the production branch. With automatic production deployments enabled, Vercel builds the merged commit. Check the production domain after the deployment succeeds.

## No preview for the commit?

Check the GitHub commit status and Vercel’s build settings. In a monorepo, a change to shared content outside the project root may be excluded. Check any ignored build step and whether the project includes files outside the root. For a private repository, check the commit author’s project access. Try a save with the editor account that will publish regularly.

To deploy Pages CMS itself, see [self-hosting on Vercel](/docs/self-hosting/vercel/).
