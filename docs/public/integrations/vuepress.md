---
title: VuePress
description: Edit VuePress guides and public images without exposing site configuration.
---

Use this setup for VuePress rooted at `docs`. The guide index lives in `README.md`. Public images go under the default `.vuepress/public` folder.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: docs/.vuepress/public/images
  output: /images
content:
  - name: guides
    label: Guides
    type: collection
    path: docs/guide
    exclude: [README.md]
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: description, type: text }
      - { name: body, type: code, options: { format: markdown } }
```

## Keep the guide index

[VuePress](https://vuepress.vuejs.org/guide/page.html) maps `docs/guide/README.md` to `/guide/`. The collection excludes this file to protect the index. Change its introduction directly in GitHub. In the starter, the index and sidebar link to each guide automatically. The title field supplies the page heading, so start sections with `##`. Add new pages to the sidebar separately if the theme uses manual navigation.

Use the code field for custom Vue components. For an image uploaded to `docs/.vuepress/public/images/map.png`, use `/images/map.png` in Markdown. In Vue templates, check the [public asset rules](https://vuepress.vuejs.org/guide/assets.html) for your deployment base.

## Check the index route

Commit the configuration. In **Guides**, change a guide title, add an image and save. Pull the commit and run `npx vuepress dev docs`. Open `/guide/` and follow the updated link. Check the heading, image and any embedded components.
