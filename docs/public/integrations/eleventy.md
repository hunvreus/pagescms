---
title: Eleventy
description: Include new Markdown posts in an Eleventy collection and publish images.
---

This example assumes `src` is your input directory and `src/images` is copied to `/images`. The `posts` tag puts entries in `collections.posts`. Match your list template’s tag.

## Configure the collection

[Connect the repository](/docs/quick-start/#1-open-your-repository) and add the example to `.pages.yml` at the repository root. If you already have a configuration, add the collection under `content` and check the media paths.

Before editing an existing file, compare its front matter with `fields`. If you need to keep keys outside the form, enable [content merging](/docs/configuration/settings/#content-merging).

```yaml title=".pages.yml"
media:
  input: src/images
  output: /images
content:
  - name: posts
    label: Posts
    type: collection
    path: src/posts
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: tags, type: string, list: true, default: [posts] }
      - { name: date, type: date }
      - { name: body, type: rich-text }
```

## Match the collection and image paths

If the list template loops over `collections.blog`, change the default tag to `[blog]`. Defaults apply to new entries. To keep every post in the same [collection](https://www.11ty.dev/docs/collections/), you can set the tag in your directory data file and omit the field.

If the project doesn't already copy images, add this [passthrough mapping](https://www.11ty.dev/docs/copy/) inside your existing Eleventy configuration function.

```js
eleventyConfig.addPassthroughCopy({ 'src/images': 'images' })
```

For posts that use Liquid, add [preservation rules](/docs/configuration/fields/rich-text/#template-syntax) for both `{{ … }}` and `{% … %}` to the body field. Keep layout and permalink defaults in the directory data file.

## Check the post list

Commit the configuration. In **Posts**, create a post with an image, save and pull the commit. Run `npx @11ty/eleventy --serve`. Follow the post link from the list and open the image. If the post builds but is absent from the list, compare the saved tags with the collection name in the template.
