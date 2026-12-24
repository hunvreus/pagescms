---
title: Object
description: Group related fields into a nested object, such as an address or SEO settings.
---

Groups fields into a nested object.

Add this field under `fields` in `.pages.yml`:

```yaml
- name: author
  type: object
  fields:
    - name: name
      type: string
    - name: email
      type: string
```

A saved value in YAML or Markdown front matter might look like:

```yaml
author:
  name: Sam Lee
  email: sam@example.com
```

With `list: true`, it becomes a list of objects:

```yaml
- name: links
  type: object
  list: true
  fields:
    - name: label
      type: string
    - name: url
      type: string
```

A saved value in YAML or Markdown front matter might look like:

```yaml
links:
  - label: GitHub
    url: https://github.com/acme
```

Long lists can collapse each item behind a summary; see [Lists](/docs/configuration/fields/#lists).

## Collapsible objects

Set `collapsible: true` to let editors collapse a single object. It starts open. To start closed and show a summary, use the expanded form.

```yaml
- name: seo
  label: SEO
  type: object
  collapsible:
    collapsed: true
    summary: '{fields.title}'
  fields:
    - name: title
      label: Page title
      type: string
    - name: description
      label: Meta description
      type: text
```

The summary updates as you edit. Both `{title}` and `{fields.title}` read the nested title. If the summary is empty or omitted, the toggle shows the object label or field name. A validation error inside the object opens it automatically.

Collapsing a field leaves its saved structure unchanged. For a list of objects, configure [`list.collapsible`](/docs/configuration/fields/#lists) instead.

## Keys

| Key           | Description                                                                                                                                                     |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fields`      | **Required.** The nested fields.                                                                                                                                |
| `collapsible` | Off by default for a single object. Use `true` or `{ collapsed, summary }`. Object lists allow folding by default. Set `list.collapsible: false` to disable it. |

## Required and read-only

- `required: true` on an object means it can't be empty. It doesn't make its child fields required.
- Child fields' `required` rules apply only once the object has some content, so an optional object can stay empty.
- `readonly: true` makes every nested field read-only.

Reuse an object across content with [components](/docs/configuration/components/).
