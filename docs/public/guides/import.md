---
title: Import a CMS configuration
description: Convert Decap CMS or Sveltia CMS YAML into a Pages CMS configuration and verify the result on a test branch.
---

Import converts a Decap CMS or Sveltia CMS configuration to `.pages.yml` in your browser. Your posts and images stay where they are. The converter uses fixed rules and never sends the source to an AI service.

## Try it on a branch

1. Create a test branch containing your content. Copy your existing CMS configuration, usually `public/admin/config.yml`.
2. As a project manager, open that branch in Pages CMS. In **Configuration**, choose **Import** in the setup panel or, if you already have a configuration, in the header.
3. Select the YAML file or paste its contents. Choose **Import** to replace the editor draft. Save a copy of any unsaved work first.
4. Check paths against the repository root, required fields, date formats and filenames. Choose **Save** to commit `.pages.yml`. The previous CMS configuration stays in the repository.
5. Edit a title and inspect the GitHub diff. Create a post on the test branch, upload an image and run the site build. Check the URL and cover before switching editors.

## Decap CMS and Sveltia CMS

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

```yaml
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

Folder collections map to collections. Entries in a file collection become individual files. Simple objects, selects, dates, images and files are supported. The importer maps `{{slug}}` and `{{year}}-{{month}}-{{day}}-{{slug}}` to filenames based on the primary field. Pages CMS uses the creation date for the prefix. Custom widgets, other slug templates, localization and external media libraries can prevent conversion. Check time handling on datetime fields.

## If the import stops

Check for unsupported settings, duplicate keys or YAML aliases. Use a file up to 256 KiB. Import leaves the current draft untouched if conversion fails. You can also [configure the project manually](/docs/quick-start/#configure-it-manually).

Review editorial workflows, roles, hosting and unpublished drafts separately. These belong to your old CMS or your deployment setup.
