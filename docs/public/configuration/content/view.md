---
title: Collection views
description: Choose the columns, sorting, search and layout of a collection list.
---

`view` controls how a collection's entries are listed. Without it, Pages CMS lists each entry by its primary field.

```yaml
- name: posts
  type: collection
  path: content/posts
  view:
    fields: [title, author.name, date, draft]
    primary: title
    sort: [date, title]
    search: [title, tags]
    default:
      sort: date
      order: desc
```

## Keys

| Key              | Description                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `fields`         | Columns to show, in order. Use dots for nested fields, such as `author.name`.                                                                                                                                         |
| `primary`        | The field used as each entry's label and for `{primary}` in [filenames](/docs/configuration/content/filename/). Defaults to `title`, `name` or `label`, then the first text, number or date field, then the filename. |
| `sort`           | Fields editors can sort by.                                                                                                                                                                                           |
| `search`         | Fields searched by the search box.                                                                                                                                                                                    |
| `default.sort`   | Field to sort by initially.                                                                                                                                                                                           |
| `default.order`  | `asc` or `desc`.                                                                                                                                                                                                      |
| `default.search` | Initial search query.                                                                                                                                                                                                 |
| `foldersFirst`   | `true` to list folders before entries.                                                                                                                                                                                |
| `layout`         | `list` (default) or `tree`.                                                                                                                                                                                           |
| `checkChildren`  | Set to `true` to check for visible children before showing an expand arrow in tree view. Defaults to `false`.                                                                                                         |
| `node`           | Tree layout settings; see below.                                                                                                                                                                                      |

If you include `name` in `view.fields`, it shows the entry’s `name` field if you define one. Otherwise it shows the filename.

## Tree layout

For content organized as nested folders, such as documentation, `layout: tree` shows entries as an expandable tree. Each folder is represented by a node file inside it:

```yaml
view:
  layout: tree
  checkChildren: true
  node:
    filename: index.md
    hideDirs: nodes
```

Set `view.checkChildren: true` to hide the expand arrow on folders and node pages with no visible children. The check ignores the node file itself, `.gitkeep`, excluded files and files outside the collection’s extension or language. Try opening a folder with only `index.md`. The page stays editable without an arrow.

The default is `false`. With the check enabled, Pages CMS makes additional GitHub requests for directory metadata in batches of up to 50 paths. Nested folders may need another batch to check for node files. If a check fails, the arrow stays available. Leave the option off for large trees if opening a collection is slow.

Under `node`:

- `filename`: the file that represents its folder, such as `index.md` or `_index.md`. `node: index.md` is shorthand.
- `hideDirs`: hide folders that have a node file (`nodes`), that don't (`others`), or `all`.
