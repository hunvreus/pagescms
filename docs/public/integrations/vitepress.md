---
title: VitePress
description: Edit guides while keeping VitePress routes and custom containers.
---

With `vitepress dev docs`, the site root is `docs`. The guide folder contains pages such as `docs/guide/install.md`. This setup leaves `.vitepress` configuration outside the editable folder.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: docs/public/images
  output: /images
content:
  - name: guides
    label: Guides
    type: collection
    path: docs/guide
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: description, type: text }
      - { name: body, type: code, options: { format: markdown } }
```

## Keep links working

The Pages CMS starter uses the title field for the page heading, sidebar and homepage. Begin sections in the body with `##`. Rebuild after adding, renaming or deleting a guide to refresh the navigation.

[VitePress routes](https://vitepress.dev/guide/routing) follow filenames. Changing the heading in `install.md` leaves its URL intact. Renaming the file requires updating links and any manual sidebar entries. If you set `srcDir`, resolve the guide and [public image](https://vitepress.dev/guide/asset-handling) paths from that source directory.

Use the code field for Vue syntax, custom containers and code group markers. For guides containing only standard Markdown, use `{ name: body, type: rich-text }`.

## Check a custom container

Commit the configuration. In **Guides**, edit a sentence between `::: tip` and its closing `:::`. Save, pull the commit and run `npx vitepress build docs` followed by `npx vitepress preview docs`. Follow the sidebar link to the page and check the tip and an uploaded image. If the site uses a custom base, check the final image URL for a duplicated prefix.
