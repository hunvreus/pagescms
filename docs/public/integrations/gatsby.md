---
title: Gatsby
description: Connect Markdown files to a Gatsby site that uses the filesystem source and Remark.
---

Find the `gatsby-source-filesystem` entry for posts. This example assumes `content/blog`, `gatsby-transformer-remark` and a page creator that reads `frontmatter.slug`.

Use `{fields.slug}.md` to name new files after the URL slug. For example, a slug of `lake-walk` produces `lake-walk.md`. The shorter `{slug}` is an alias for `{primary}`, which uses the title here.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: static/uploads
  output: /uploads
content:
  - name: posts
    label: Posts
    type: collection
    path: content/blog
    filename: '{fields.slug}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: slug, type: string, required: true }
      - { name: date, type: date }
      - { name: body, type: rich-text }
```

## Find the source of the URL

Look at the query that creates pages. If the path comes from `fields.slug` generated from the filename, remove the `slug` field above and use `{primary}.md` for the filename. If the query uses `frontmatter.slug`, keep it and follow the same leading and trailing slash convention as an existing post. Changing a slug can break inbound links.

The example serves uploads directly from `static`. A GraphQL query expecting a local image file node needs a relative path to an image in a sourced directory. Check the query before pointing that field at `/uploads`.

## Check the generated page

Commit the configuration. In **Posts**, change a title without changing the slug. Save, pull the commit and run `npm run build` followed by `npx gatsby serve`. Check the original URL. If a new post fails to appear, compare the folder in `gatsby-source-filesystem` with `path`, then check the filters in your [page creation query](https://www.gatsbyjs.com/docs/how-to/routing/adding-markdown-pages/).
