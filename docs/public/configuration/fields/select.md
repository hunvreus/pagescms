---
title: Select
description: Choose one or more suggestions or let editors enter new values.
---

By default, editors can only choose from configured values. To choose from entries in another collection, use [reference](/docs/configuration/fields/reference/).

Add this field under `fields` in `.pages.yml`:

```yaml
- name: status
  type: select
  options:
    values: [draft, review, published]
```

A saved value in YAML or Markdown front matter might look like:

```yaml
status: draft
```

Use objects when the stored value differs from the label:

```yaml
- name: categories
  type: select
  options:
    multiple: true
    values:
      - { value: art, label: Art }
      - { value: music, label: Music }
```

A saved value in YAML or Markdown front matter might look like:

```yaml
categories: [art, music]
```

## Let editors add tags

Set `allowCreate: true` to accept new values. This works with both single and multiple selection.

```yaml
- name: tags
  type: select
  options:
    multiple: true
    allowCreate: true
    values: [review, movies, books]
```

Choose **movies**, type **film noir**, then press Enter or choose **Add “film noir”**. Save and reopen the entry to see both tags.

```yaml
tags: [movies, film noir]
```

New values are saved only on that entry. They don’t change `.pages.yml` or become suggestions on other entries. Omit `values` to start without suggestions.

## Options

| Option        | Description                                                                           |
| ------------- | ------------------------------------------------------------------------------------- |
| `values`      | Plain values or `{ value, label }` objects. Required unless `allowCreate` is enabled. |
| `allowCreate` | Set to `true` to accept new text values. Defaults to `false`.                         |
| `multiple`    | `true` to allow several choices, stored as a list.                                    |
| `min`, `max`  | With `multiple`, the minimum and maximum number of choices.                           |
| `placeholder` | Text shown when nothing is selected.                                                  |
