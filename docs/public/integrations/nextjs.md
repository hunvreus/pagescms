---
title: Next.js
description: Edit MDX posts while keeping imports and JSX in source.
---

The [Next.js starter](https://github.com/pagescms/nextjs-blog-template) reads Markdown files with the `.md` extension. Keep its included configuration for that setup.

Use the example below when the blog reads `content/posts/*.mdx` and parses YAML front matter. The default `@next/mdx` integration does not parse front matter on its own. Keep your existing loader or use the source-only option below.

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
    path: content/posts
    filename: '{primary}.mdx'
    fields:
      - { name: title, type: string, required: true }
      - { name: description, type: text }
      - { name: body, type: code, options: { format: mdx } }
```

## Choose where metadata lives

Check how your [MDX loader](https://nextjs.org/docs/app/guides/mdx) gets a title before saving a post.

- If it reads YAML, keep the example. The `body` field edits imports, components and prose together.
- If it uses `export const metadata`, remove `fields`, set `format: code` beside `path` and use `filename: { template: '{primary}.mdx', field: create }` so editors can supply the filename. The entire file opens as source.
- For plain Markdown with YAML, use `filename: '{primary}.md'` and a `rich-text` body without the code options.

Only let trusted authors edit executable MDX. Keep route handlers and layouts outside the collection.

## Check a route

Commit the configuration. In **Posts**, edit a heading below a component import and save. Pull the commit and run `npm run build`. Check the title and component on the rendered page.

If a new filename doesn't produce a new route, check how the app discovers posts. For a static App Router blog, the list returned by `generateStaticParams` must include the new slug. An explicit import list also needs updating.
