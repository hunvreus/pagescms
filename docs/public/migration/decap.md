---
title: Migrate from Decap CMS
description: Convert Decap CMS YAML into a Pages CMS configuration and verify the result on a test branch.
---

Import converts your Decap CMS (formerly Netlify CMS) configuration to `.pages.yml` in your browser. Your posts and images stay where they are. The converter uses fixed rules and never sends the source to an AI service.

## Try it on a branch

1. Create a test branch containing your content. Copy your existing CMS configuration, usually `public/admin/config.yml`.
2. As a project manager, open that branch in Pages CMS. In **Configuration**, choose **Import…** in the setup panel. If you already have a configuration, open **⋮** and choose **Import…**.
3. Select the YAML file or paste its contents. Choose **Import** to replace the editor draft. Save a copy of any unsaved work first.
4. If existing files contain keys you need to keep outside the form, enable [content merging](/docs/configuration/settings/#content-merging) in the draft. Check paths, required fields and the settings below. Choose **Save** to commit `.pages.yml`. The previous CMS configuration stays in the repository.
5. Edit a title and inspect the GitHub diff. Create a post on the test branch, upload an image and run the site build. Check the URL and cover before switching editors.

## Convert a folder collection

Choose the YAML file containing `collections`. For example, a site with Markdown posts in `content/posts` and images in `public/images` might have this file in `public/admin/config.yml`.

```yaml
media_folder: public/images
public_folder: /images
collections:
  - name: posts
    folder: content/posts
    create: true
    fields:
      - { name: title, widget: string }
      - { name: body, widget: markdown }
```

The corresponding `.pages.yml` uses the same directories. Both fields are required because the source does not set `required: false`.

```yaml title=".pages.yml"
media:
  input: public/images
  output: /images
content:
  - name: posts
    label: posts
    type: collection
    path: content/posts
    filename: '{primary}.md'
    operations: { create: true, delete: true }
    fields:
      - { name: title, type: string, required: true }
      - { name: body, type: rich-text, required: true }
```

## Before the first edit

Import keeps explicit `yaml-frontmatter`, `toml-frontmatter` and `json-frontmatter` formats. It also supports whole YAML, TOML and JSON files. Generic `frontmatter` maps to YAML. Check the [format](/docs/configuration/content/formats/) against an existing post, especially if its opening line is `+++` or `{`.

Markdown widgets become rich-text fields. If your content contains Hugo shortcodes or Liquid tags, add [template preservation](/docs/configuration/fields/rich-text/#template-syntax) to the field before editing visually. For Hugo, use the following body field.

```yaml
- name: body
  type: rich-text
  required: true
  options:
    preserve:
      - hugo-shortcodes
```

For Liquid, replace `hugo-shortcodes` with both delimiter pairs from the [Jekyll guide](/docs/integrations/jekyll/). Use **Source** for nested expressions. Check the diff and render a post with these tags on your test branch.

## Check new filenames and dates

Decap’s `{{slug}}` maps to `{primary}`. If you set `identifier_field`, it must point to a string, text, number or date field. Check that it appears as `view.primary`. For `{{year}}-{{month}}-{{day}}-{{slug}}`, Pages CMS uses the creation date. Try a backdated post if your URLs depend on the date in the filename. Compare the generated URL with one from Decap.

The top-level `slug` block controls encoding, accent removal and separators. Import accepts `encoding`, `clean_accents` and `sanitize_replacement`, then adds a note to the draft. Pages CMS uses its own [filename rules](/docs/configuration/content/filename/). Try a title with accents and punctuation and verify the URL. Existing files keep their names.

## Finish pending reviews

If you use `publish_mode: editorial_workflow`, the draft includes a reminder that the workflow and unpublished entries stay in Decap. Review unpublished entries and open pull requests before retiring the old admin page. [Invite your editors](/docs/guides/collaborators/) and verify they can save on the intended branch.

## If import fails

Use a YAML file up to 256 KiB without duplicate keys or aliases. Field names must be unique within each group. Write boolean options such as `required: false` without quotes. Import accepts folder and file collections, local media paths and standard fields including strings, text, booleans, numbers, dates, images, files, selects and nested objects. It maps Markdown to rich text.

Custom widgets, other slug patterns, localization and external media libraries can block conversion. If that happens, your draft stays intact. [Map the fields manually](/docs/quick-start/#configure-it-manually) and compare a saved post with the original.
