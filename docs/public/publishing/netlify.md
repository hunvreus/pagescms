---
title: Publish to Netlify
description: Review a Pages CMS edit in a Netlify Deploy Preview, trace an Eleventy cover image through the build and verify the production deploy.
---

Netlify can build a [Deploy Preview](https://docs.netlify.com/deploy/deploy-types/deploy-previews/) for a GitHub pull request. A save on a branch alone may have no preview until you open the pull request.

## Check the build directories

Find the production branch, base directory, build command and publish directory in your Netlify project or `netlify.toml`. For the [Eleventy example](/docs/integrations/eleventy/), the build copies images into `_site`.

| What to check                | Example                  |
| ---------------------------- | ------------------------ |
| Post edited in Pages CMS     | `src/posts/coast.md`     |
| Uploaded cover               | `src/images/coast.jpg`   |
| Image URL stored in the post | `/images/coast.jpg`      |
| File Netlify publishes       | `_site/images/coast.jpg` |

## Review the cover

1. Create a branch in the repository linked to Netlify. [Open it in Pages CMS](/docs/quick-start/), replace an image in the post and save. Use a cover if your configuration defines one, or insert the image in the body.
2. Open a GitHub pull request into the production branch. With Deploy Previews enabled, follow the Netlify check to the preview. Check the image on both the post and the index.
3. To revise the cover, save on the same branch. Wait for the preview to finish building the new commit before refreshing.
4. Merge when ready. Check the production deploy in Netlify and open the live post.

## The preview has a broken image

Check the filename and capitalization in GitHub. Run the build and look for `_site/images/coast.jpg`. If it’s missing, check Eleventy’s passthrough copy settings. If it’s present, compare the rendered URL with the path relative to the publish directory. The URL should omit `_site`.

To run the editor itself on Netlify, see [self-hosting on Netlify](/docs/self-hosting/netlify/).
