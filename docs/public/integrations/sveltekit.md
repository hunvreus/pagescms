---
title: SvelteKit
description: Edit file-based posts and static uploads in a SvelteKit blog.
---

SvelteKit leaves post loading to your application. This example assumes posts in `src/lib/posts` with YAML front matter. A glob such as `import.meta.glob('/src/lib/posts/*.md')` finds the files. Your site still needs a Markdown parser or a preprocessor such as mdsvex to read them.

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
    path: src/lib/posts
    filename: '{primary}.md'
    fields:
      - { name: title, type: string, required: true }
      - { name: date, type: date }
      - { name: body, type: rich-text }
```

## Match the file extension

For mdsvex, check the extensions in `svelte.config.js` and the glob used to list posts. If both expect `.svx`, set `filename: '{primary}.svx'`. Use this field for a body containing Svelte components or expressions.

```yaml
- { name: body, type: code, options: { format: markdown } }
```

The format selects syntax highlighting. The site’s preprocessor compiles the components. Keep `+page.svelte` and other [route files](https://svelte.dev/docs/kit/project-structure) outside the editable folder.

## Check a new slug

Commit the configuration. In **Posts**, add a post with an image and save. Pull the commit and run `npm run build` followed by `npm run preview`. Follow the link from the post list. If a post appears in the list but returns a 404, check how the route maps the slug to the source filename.

Check that the image loads from `/uploads/`. For a site mounted below the domain root, include its base path once, in the template or in `output`.
