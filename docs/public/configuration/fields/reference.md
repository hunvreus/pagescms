---
title: Reference
description: Link an entry to items in a collection or rows in a JSON or YAML file.
---

Picks one or more entries from another collection or rows from a single file, such as a post's author or a product's categories.

Add this field under `fields` in `.pages.yml`:

```yaml
- name: author
  type: reference
  options:
    collection: authors
```

A saved value in YAML or Markdown front matter might look like:

```yaml
author: content/authors/sam-lee.md
```

By default the entry's path is stored. Use `value` and `label` to store and display something else:

```yaml
- name: authors
  type: reference
  options:
    collection: authors
    multiple: true
    value: '{basename}'
    label: '{primary} ({fields.role})'
    search: fields.name,role
```

A saved value in YAML or Markdown front matter might look like:

```yaml
authors: [sam-lee, ana-silva]
```

## Reference rows in one file

For a JSON or YAML file with a list of objects, use its content name in `collection`. Choose a unique, stable field for `value`. The default `{path}` is the same for every row.

```yaml
content:
  - name: topics
    type: file
    path: static/topics.json
    list: true
    fields:
      - { name: id, type: string, required: true }
      - { name: category, type: string }
  - name: posts
    type: collection
    path: content/posts
    fields:
      - name: topic
        type: reference
        options:
          collection: topics
          value: '{id}'
          label: '{category}'
          search: category
```

With `[{"id":"t-1","category":"Good"},{"id":"t-2","category":"Fluffy"}]` in `static/topics.json`, selecting **Fluffy** saves `topic: t-2`. You can reorder rows or change a label without breaking the reference. You can also use `value: '{category}'` if categories are unique and never renamed.

Use a string field and quote IDs in the file to preserve large numbers or leading zeros. Numeric keys must be integers between -9,007,199,254,740,991 and 9,007,199,254,740,991. If you choose `value: '{name}'`, every row must have a name. Use `{primary}` to store the primary field instead.

The picker checks the entire list for missing or duplicate keys before showing results. For a localized file, it uses the current locale or the configured default. Lists support up to 10,000 rows within the 5 MB entry limit. Values can contain up to 1,024 characters and labels up to 4,096.

## Options

| Option       | Description                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| `collection` | **Required.** The `name` of a collection or a file with `list: true`.                                               |
| `value`      | Template for the stored value. Default `{path}` for collections. Required for list files.                           |
| `label`      | Template for what editors see. Default `{name}`.                                                                    |
| `search`     | Comma-separated fields to search, such as `fields.name,email`. Default `name` searches the filename in collections. |
| `multiple`   | `true` to allow several entries, stored as a list.                                                                  |
| `min`, `max` | With `multiple`, the minimum and maximum number of entries.                                                         |

## Template tokens

| Token              | Value                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `{path}`           | The entry's file path                                                                                                                            |
| `{name}`           | Collection filename including the extension. Use `{fields.name}` for a field named `name`. List labels and searches default to the primary field |
| `{basename}`       | Collection filename without its extension, or the containing folder for a configured node file                                                   |
| `{primary}`        | The entry's [primary field](/docs/configuration/content/view/)                                                                                   |
| `{fields.<field>}` | Any field, including nested ones such as `{fields.company.name}`                                                                                 |
| `{<field>}`        | Shorthand for `{fields.<field>}` when no token above matches                                                                                     |
| `{locale}`         | The language, for [localized](/docs/configuration/localization/) collections                                                                     |

Use `value: '{basename}'` to store `audit` for `services/audit.md`, even if the title changes or the entry has `slug: performance-audit`. Both `{slug}` and `{fields.slug}` still read that field.

For [page bundles](/docs/configuration/content/filename/#page-bundles-and-date-folders), set `view.node` on the target collection. With `view.node: _index.md`, `products/acme/_index.md` gives `acme`. The files localization scheme removes the configured locale first, so `team/jane-doe/_index.fr.md` gives `jane-doe`. A node at the collection root keeps its filename stem.

Use `{path}` when different folders contain entries with the same basename. A field named `basename` takes precedence over the derived value. In a list file, `{basename}` always refers to a row field.

Changing `value` later doesn't update entries that already store the old format.
