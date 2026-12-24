---
title: Astro
description: Map Astro content collections to Pages CMS, use local images with image(), and choose how to edit Markdown and MDX.
---

An Astro blog that reads files from GitHub can keep its existing loader and build. Pages CMS writes the files. Astro validates them when the site builds.

Starting from scratch? [Create an Astro blog in Pages CMS](https://app.pagescms.org/?template=astro-blog). The [GitHub template](https://github.com/pagescms/astro-blog-template) includes four posts, covers and both configuration files below. Clone your new repository and run `npm ci` followed by `npm run dev`.

## 1. Check the collection

Look in `src/content.config.ts` for the [collection loader](https://docs.astro.build/en/guides/content-collections/). This example reads Markdown directly inside `src/content/blog`. For an existing site, use its own schema and paths.

```ts title="src/content.config.ts"
import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

const blog = defineCollection({
  loader: glob({
    base: './src/content/blog',
    pattern: '*.md',
  }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      description: z.string().optional(),
      author: z.string().optional(),
      cover: image().optional(),
      date: z.coerce.date(),
    }),
})

export const collections = { blog }
```

## 2. Match the fields

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: src/assets/blog
  output: ../../assets/blog
content:
  - name: blog
    label: Blog
    type: collection
    path: src/content/blog
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: description, type: text }
      - { name: author, type: string }
      - { name: cover, type: image }
      - { name: date, type: date, required: true }
      - { name: body, type: rich-text }
```

`path` matches the loader’s base. The filename ends in `.md` to match its pattern. Each field name matches a front matter key except `body`, which edits the Markdown below the closing `---`. The starter sorts stories by `date`, newest first. If your schema uses `pubDate`, use that name in both files.

## 3. Check the image path

Open **Blog**, edit a description and pick a cover. Save, then inspect the commit on GitHub. For `src/content/blog/swimming-before-sunrise.md`, the field should contain `cover: ../../assets/blog/coast.jpg` when you choose `coast.jpg`.

- `input` is the upload folder in the repository. `output` is the path written into the post. The example uses the same depth for every post so Astro’s `image()` resolves the relative path.
- For images served unchanged from `public/images`, use `input: public/images`, `output: /images` and a string schema for the URL. Render that URL with an ordinary `<img>`.
- For [translations](/docs/configuration/localization/) in nested directories, adjust the loader pattern and check image paths from each depth. Public URLs avoid depth-dependent paths.

Pull the commit and run `npm run build`. Confirm that the page shows the new description and Astro generates the cover. If your host builds on push, check the deployed page too.

## Edit MDX and template syntax

For MDX, install [Astro’s MDX integration](https://docs.astro.build/en/guides/integrations-guide/mdx/). In the example above, change the loader to `pattern: '*.{md,mdx}'` to read both extensions. Set `filename: '{primary}.mdx'` if new posts should use MDX. This doesn't rename existing posts.

| Body content                      | Field       |
| --------------------------------- | ----------- |
| Markdown and simple tags          | `rich-text` |
| Imports, expressions or JSX props | `code`      |

The visual editor preserves Markdown comments and simple tags like `<Badge text="New" />` as source blocks. Switch to **Source** to change a tag. Use [snippets](/docs/configuration/fields/rich-text/#snippets) to insert reusable markup from the slash menu.

For posts that import components or pass objects as props, replace the body field with this one. Keep the front matter fields.

```yaml
- name: body
  type: code
  options:
    format: mdx
```

Try changing a sentence next to a component. Check the saved diff for changes to its imports or props and build the page. MDX can run code during the build. Give source access only to trusted contributors.

## Edit data used by an Astro component

If the text lives in an `.astro` component, move the editable values into a collection or a [data file](/docs/configuration/content/#files). For Astro’s `file()` loader, point a single file entry at the JSON or YAML source. Set `list: true` if the root is an array. A remote API needs to be edited at its source.
