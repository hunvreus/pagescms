---
title: Publish to Cloudflare Pages
description: Use a Cloudflare Pages branch preview to review a saved post, check draft visibility in Hugo and publish the reviewed commit.
---

With a Cloudflare Pages project connected to GitHub, you can share one branch URL with reviewers while you revise a post. Each successful preview build updates that URL.

## Set up a review branch

1. In the Pages project, check the production branch and which branches allow [preview deployments](https://developers.cloudflare.com/pages/configuration/preview-deployments/). Create a branch such as `review` in GitHub.
2. [Open that branch in Pages CMS](/docs/quick-start/). For the [Hugo example](/docs/integrations/hugo/), point the posts collection at `content/posts` and upload images to `static/uploads`. Hugo generates the published files under `public`.
3. Edit a published post and save. In the Pages project’s deployments, find the preview for the commit. Open its branch alias, for example `review.field-notes.pages.dev` for a project named `field-notes`.

The branch alias follows new builds. Use the unique deployment URL when you need reviewers to see one specific revision. Preview URLs are public by default. Set up access controls before putting confidential material in a preview.

## Build succeeded but the post is missing

Hugo normally skips posts with `draft: true` even on a preview branch. Check the post’s draft flag and publication date. To include drafts only in previews, use `hugo --buildDrafts` for the preview build and keep the usual production command. This can expose every draft in that build.

## Publish the reviewed post

When the post is ready, clear **Draft**, save and verify the branch preview. Merge into the production branch and check the production deployment. For a Direct Upload project, run your usual build and upload workflow after the merge.
