---
title: Hugo
description: Edit posts, preserve shortcodes and configure Hugo front matter.
---

Check the first line of a post. For YAML between `---` markers, use the example below. For TOML between `+++` markers, set `format: toml-frontmatter` alongside `path`. Keep one format per collection.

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
    path: content/posts
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: date, type: date }
      - { name: draft, type: boolean, default: true }
      - name: body
        type: rich-text
        options:
          preserve:
            - hugo-shortcodes
```

## Match the folder layout

The example creates `content/posts/hello.md`. If the folder also contains a section introduction, add `exclude: [_index.md]` beside `path` and manage the introduction as a separate [file](/docs/configuration/content/#files).

For [page bundles](https://gohugo.io/content-management/page-bundles/), replace the filename and set the [tree view](/docs/configuration/content/filename/#page-bundles-and-date-folders) to open the right file when you select a folder.

| Bundle | Filename template       | Tree node   |
| ------ | ----------------------- | ----------- |
| Leaf   | `'{primary}/index.md'`  | `index.md`  |
| Branch | `'{primary}/_index.md'` | `_index.md` |

For example, a leaf bundle uses `view: { layout: tree, node: index.md }`. The media settings above put images in a shared static folder. If your theme uses page resources, check where it looks for images before switching to shared uploads.

## Check a shortcode in a draft

Commit the configuration. In **Posts**, create a draft and add `{{< figure src="/uploads/lake.jpg" >}}` in **Source** using an image you uploaded. Switch back to the visual editor, edit the surrounding prose and save. Check that the commit preserves the [shortcode](https://gohugo.io/content-management/shortcodes/), including quoted arguments.

Pull the commit and run `hugo server -D`. Check the figure, then clear **Draft** when ready to publish. A future publication date can also hide a post.
