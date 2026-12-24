---
title: Migrate from Sveltia CMS
description: Import a Sveltia CMS YAML configuration, check how individual files map to Pages CMS and test media and localized fields on a branch.
---

Start with the GitHub branch that contains your site. If Sveltia uses another Git provider, make a copy of the site in GitHub first. Import reads the configuration only. It leaves the original files and Sveltia admin page in place.

## Import your configuration

1. Create a test branch. Find the YAML file your Sveltia admin page loads, often `admin/config.yml` under the site’s public directory. Use the source file containing `collections` or `singletons`.
2. Open that branch as a project manager in Pages CMS. In **Configuration**, copy any unsaved changes somewhere safe, then choose **Import…** in the setup panel or the **⋮** menu.
3. Upload the YAML file or paste its contents and choose **Import**. The result replaces the editor draft. If existing files contain keys you need to keep outside the form, enable [content merging](/docs/configuration/settings/#content-merging) in the draft. Review it before choosing **Save**, which commits `.pages.yml`.

## Convert a file collection

Suppose your homepage title lives in `data/home.yml`. Sveltia groups the file under `site`.

```yaml
collections:
  - name: site
    files:
      - name: home
        file: data/home.yml
        fields:
          - { name: title, widget: string, required: false }
```

Pages CMS gives the file its own entry. The group and file names become `site-home`. The title stays optional.

Suppose `data/home.yml` also contains a `subtitle` that editors should leave untouched. The imported form only includes `title`. The example below adds [content merging](/docs/configuration/settings/#content-merging) to preserve `subtitle` on save. This setting applies across the configuration. If the draft already has a `settings` section, add `merge: true` under its `content` key. Omit it if `title` is the only key.

```yaml title=".pages.yml"
settings:
  content:
    merge: true
content:
  - name: site-home
    label: home
    type: file
    path: data/home.yml
    operations: { delete: false }
    fields:
      - { name: title, type: string, required: false }
```

Top-level `singletons` work too. A singleton named `home` keeps that name and file path. If two entries would have the same name, import stops so you can rename one in your copy of the YAML.

## Before the first edit

- **Fixed files.** Import sets `operations.delete: false` on each file. Editors can change the homepage without being able to delete its data file.
- **Galleries and attachments.** Image and file fields with `multiple: true` get `options.multiple: true`. Reorder two images and check that the saved list still contains both paths.
- **File formats.** Import keeps explicit YAML, TOML and JSON front matter. Generic `frontmatter` maps to YAML. Compare the [format](/docs/configuration/content/formats/) with the opening lines of an existing post.
- **Filenames.** If you used global `slug` settings for encoding, accents or separators, check a new post’s filename. Pages CMS uses its own [filename rules](/docs/configuration/content/filename/) and flags the difference in the draft.
- **Template tags.** For Markdown with Hugo shortcodes or Liquid tags, configure [template preservation](/docs/configuration/fields/rich-text/#template-syntax) before editing in the visual editor. Use **Source** for nested expressions.

Save a title change and inspect the GitHub diff. The change should land in `data/home.yml` with the original keys intact. Build the site and check the homepage before switching editors.

## If import fails

Use a YAML file up to 256 KiB without duplicate keys or aliases. Import supports folder and file collections, local media, strings, text, Markdown, booleans, numbers, dates, images, files, selects and nested objects.

Import stops for `i18n`, `media_libraries` and `media_library`. Each field name must be unique within its group. Use unquoted `true` or `false` for `required`. Map your files with [localization settings](/docs/configuration/localization/) and test an edit in one language. Custom widgets, unsupported filename patterns and external media libraries also need [manual configuration](/docs/quick-start/#configure-it-manually). Your draft stays intact if import fails.
