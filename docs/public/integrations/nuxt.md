---
title: Nuxt Content
description: Match a Nuxt Content collection and retain MDC components.
---

Check `content.config.ts`. A page collection with `source: "blog/**/*.md"` under the default content root reads this folder. Add any other required schema keys to `fields`.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: public/uploads
  output: /uploads
content:
  - name: posts
    label: Posts
    type: collection
    path: content/blog
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: description, type: text }
      - { name: body, type: code, options: { format: markdown } }
```

## Match the source and the route

The [collection source](https://content.nuxt.com/docs/collections/define) is relative to the content root. Pages CMS paths are relative to the repository. For example, `source: 'articles/**/*.md'` under the default root maps to `path: content/articles`. Changing the URL prefix leaves the source directory unchanged.

Keep numeric prefixes in filenames if the site uses them for ordering. For plain Markdown, replace the body with `{ name: body, type: rich-text }`. Keep the code field for [MDC components](https://content.nuxt.com/docs/files/markdown) with props, slots or nested blocks.

## Check a component

Commit the configuration. In **Posts**, edit a sentence inside an existing `::callout` block and save. Check the commit for the opening directive, slot names and closing `::`. Pull it and run `npm run dev`. If the page doesn't appear, check the query’s collection name and path against the page collection in `content.config.ts`.
