---
title: Publish to GitHub Pages
description: Find the source behind a GitHub Pages site, edit a Jekyll post and verify the published image URL under your repository path.
---

In the GitHub repository, open **Settings → Pages**. The [publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) tells you where to start.

[GitHub Pages on GitHub Free](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) requires a public repository. When starting from a template in Pages CMS, turn off **Make this repository private** to create a public repository.

## Find the files to edit

- **Deploy from a branch.** Check the selected branch and folder. For a [Jekyll site](/docs/integrations/jekyll/), use `_posts` at the root or `docs/_posts` when the source folder is `/docs`. For `/docs`, also change `media.input` to `docs/assets/uploads` so images land inside the published folder. If a separate build writes generated HTML to `gh-pages`, follow that build back to its source branch.
- **GitHub Actions.** Open the workflow in `.github/workflows/`. Check which branches and paths trigger it, where the build runs and which directory gets uploaded. Map the original posts in `.pages.yml`. The build recreates the uploaded directory on each run.

## Publish a change

1. [Open the source branch](/docs/quick-start/) in Pages CMS. Keep `.pages.yml` at the repository root even if Jekyll runs under `docs/`.
2. Replace an image in the post and save. If you worked on a review branch, merge the change into the branch that triggers publication when ready.
3. In GitHub, open **Actions**. Find the Pages deployment for the published commit, open its URL and check the post.

## The post loads but the image is missing

The following example assumes your post has `cover` and `cover_alt` fields. For a site at `https://owner.github.io/travel/`, a cover stored as `/assets/uploads/coast.jpg` should render at `/travel/assets/uploads/coast.jpg`. With `baseurl: /travel` in Jekyll’s `_config.yml`, apply the prefix in the layout once.

```liquid
<img src="{{ page.cover | relative_url }}" alt="{{ page.cover_alt | escape }}">
```

Inspect the rendered image URL. If it starts with `/travel/travel/`, remove the duplicate prefix from the stored path or the template.
