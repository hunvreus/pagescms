---
title: Jekyll
description: Create dated Jekyll posts on GitHub Pages and preserve Liquid tags.
---

Jekyll reads `_posts` and derives the date from each filename. This example creates `YYYY-MM-DD-title.md`. Replace `post` with your theme’s layout name.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

If existing posts have additional keys such as `date` or `permalink`, add them to `fields` or enable [content merging](/docs/configuration/settings/#content-merging) before editing.

```yaml title=".pages.yml"
media:
  input: assets/uploads
  output: /assets/uploads
content:
  - name: posts
    label: Posts
    type: collection
    path: _posts
    filename: '{year}-{month}-{day}-{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: layout, type: string, default: post }
      - { name: published, type: boolean, default: true }
      - name: body
        type: rich-text
        options:
          preserve:
            - { start: '{{', end: '}}' }
            - { start: '{%', end: '%}' }
```

## Keep the date and image URLs predictable

The [filename tokens](/docs/configuration/content/filename/#tokens) use the creation date. For a backdated post, use the [filename input](/docs/configuration/content/filename/#let-editors-change-the-filename) when creating it. An explicit `date` in the front matter overrides the filename date.

For a GitHub Pages project at `/my-repo/`, a Markdown image pointing to `/assets/uploads/photo.jpg` may miss the project path. Include the prefix in `output` if the site doesn't add it. If a layout already applies `relative_url`, keep the unprefixed value.

To run the starter’s pinned Jekyll version on GitHub Pages, select **GitHub Actions** in the repository’s Pages settings. Use the [Jekyll workflow](https://github.com/actions/starter-workflows/blob/main/pages/jekyll.yml) with Ruby 3.4 and your default branch. The built-in branch build uses [GitHub’s bundled version](https://pages.github.com/versions/).

## Check a Liquid expression

Commit the configuration. In **Posts**, create a post and add `{{ page.title }}` in **Source**. Switch back to the visual editor, change the surrounding text and save. Check that the commit contains the literal expression and a [dated filename](https://jekyllrb.com/docs/posts/).

Pull the commit and run `bundle exec jekyll serve`. Check that the expression displays the title. The two [preservation rules](/docs/configuration/fields/rich-text/#template-syntax) keep output expressions and control tags intact. Use **Source** for nested expressions and raw blocks. If the post is missing, check `published` and the post date.
