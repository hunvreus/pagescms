---
title: Configuration overview
description: The structure of .pages.yml, the file that tells Pages CMS what to edit.
---

`.pages.yml` sits at the root of your repository and describes what can be edited: which folders and files, which fields they have, and where uploads go. It describes your existing files; it doesn't change how your site is built.

## Edit it

Managers can open **Configuration** in any project to edit `.pages.yml` with validation and autocompletion. You can also commit it like any other file. Each branch reads its own copy.

Unknown keys produce warnings. Errors such as wrong types prevent saving. When the app detects a broken branch configuration, managers can open the editor from the **Configuration** sidebar item marked **Invalid**.

Pages CMS accepts common 2.x configuration forms. A field or component with a non-empty `fields` list defaults to `type: object`. When a field supplies both `type` and `component`, a resolved component supplies the type. Pages CMS trims outer slashes from content paths and media inputs and trailing slashes from media outputs. It also accepts legacy `settings: false`, `hide`, `cache`, and `commit.message` settings. The YAML you save keeps its original spelling and structure.

## Import

If you have a [Decap CMS](/docs/migration/decap/) or [Sveltia CMS](/docs/migration/sveltia/) configuration, open **Configuration** and choose **Import…** in the setup panel or the **⋮** menu. Upload the YAML file or paste its contents. Pages CMS converts it in your browser without AI. The separate [Auto-generate](/docs/guides/auto-configure/) action on Hosted can send file samples to an AI provider.

Copy any unsaved changes first. Import replaces the editor draft. Review the result before choosing **Save** to commit `.pages.yml`.

## A complete example

```yaml title=".pages.yml"
media:
  input: public/uploads
  output: /uploads

content:
  - name: posts
    label: Blog posts
    type: collection
    path: content/posts
    view:
      fields: [title, date]
      default: { sort: date, order: desc }
    fields:
      - name: title
        type: string
        required: true
      - name: date
        type: date
      - name: cover
        type: image
      - name: seo
        component: seo
      - name: body
        type: rich-text

  - name: settings
    label: Site settings
    type: file
    path: data/settings.json
    fields:
      - name: title
        type: string
      - name: seo
        component: seo

components:
  seo:
    type: object
    fields:
      - name: description
        type: text
      - name: image
        type: image

actions:
  - name: deploy
    label: Deploy site
    workflow: deploy.yml

settings:
  content:
    merge: true
```

## Top-level keys

| Key                                             | Description                                                 |
| ----------------------------------------------- | ----------------------------------------------------------- |
| [`content`](/docs/configuration/content/)       | Collections, single files and sidebar groups                |
| [`media`](/docs/configuration/media/)           | Where uploads are stored and the paths written into content |
| [`components`](/docs/configuration/components/) | Reusable field definitions                                  |
| [`i18n`](/docs/configuration/localization/)     | Content languages                                           |
| [`actions`](/docs/configuration/actions/)       | Buttons that run GitHub Actions workflows                   |
| [`settings`](/docs/configuration/settings/)     | Saving, commit messages, cache and configuration editing    |

Most projects only need `content` and `media`. Field types are listed under [Fields](/docs/configuration/fields/).

## For AI agents

The [compact configuration reference](/docs/reference/) summarizes the whole format on one page. Pages CMS uses it to generate configurations, and it works well as context for coding agents.
