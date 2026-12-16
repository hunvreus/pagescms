---
title: Publish on Vercel or GitHub Pages
description: Connect the GitHub repository behind a site on Vercel or GitHub Pages and trace a saved content change through deployment.
---

Pages CMS saves content to a branch in GitHub. Your host decides which commits to build and publish. Keep your existing site and build command.

## Find the source files

1. Check which repository and branch your host publishes. In a monorepo, also check the site’s root directory.
2. [Open the same repository](/docs/quick-start/) in Pages CMS. Choose a test branch for the first edit if you want to review it before publication.
3. Configure the files your site reads. For example, if a Next.js site lives under `apps/web`, use `apps/web/content/posts` in the [Next.js example](/docs/integrations/nextjs/). Keep `.pages.yml` at the repository root. Avoid generated folders such as `out`, `dist` and `_site`.
4. Change a title, save and open the commit on GitHub. Check the branch, changed path and commit SHA.

## Vercel

Open **Deployments** in the site’s Vercel project. Find the deployment for that commit. With [Vercel’s Git integration](https://vercel.com/docs/deployments/git), a push to a preview branch normally generates a preview. Open the preview URL and check the changed page. Merge the reviewed branch into the production branch to publish it when automatic deployments are enabled.

If there is no deployment, check the GitHub commit status and Vercel’s project settings. Check whether the build ignores the changed path, especially for content outside the project root. For private repositories, check the commit author’s access to the Vercel project. Test a save from the account your editor will use.

A deployment preview shows a saved commit. Unsaved edits stay in Pages CMS. To run the editor itself on Vercel, see [self-hosting on Vercel](/docs/self-hosting/vercel/).

## GitHub Pages

In the GitHub repository, open **Settings → Pages** and check the [publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

- **Deploy from a branch** publishes from the selected branch and either its root or `/docs`. If Jekyll reads posts from `docs/_posts`, use that path in the [Jekyll configuration](/docs/integrations/jekyll/).
- **GitHub Actions** runs your workflow. Check its branch and path filters, build command and output directory. Edit the files that feed the build.

Open **Actions** and find the Pages deployment for the published commit. Follow the deployment URL and check the title and an image. If the project lives under `/repo-name/`, check that the rendered image URL includes the project path exactly once.
