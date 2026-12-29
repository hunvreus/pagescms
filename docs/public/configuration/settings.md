---
title: Settings
description: Control how content is saved, commit messages and authors, configuration editing and the cache.
---

`settings` holds repository-wide options. All of them are optional.

```yaml
settings:
  content:
    merge: true
  commit:
    identity: user
    allowCustomMessage: true
    templates:
      update: 'content: update {path}'
  cache: true
```

| Key                         | Default   | Description                                                                               |
| --------------------------- | --------- | ----------------------------------------------------------------------------------------- |
| `content.merge`             | `false`   | Keep keys your fields don't describe. See [below](#content-merging).                      |
| `commit.templates`          | See below | Commit message templates.                                                                 |
| `commit.identity`           | `app`     | Who is recorded as the committer.                                                         |
| `commit.allowCustomMessage` | `false`   | Let editors write their own commit message when saving.                                   |
| `site`                      | Unset     | [Website URLs](#website-urls) for saved pages and branch deployments.                     |
| `cache`                     | `false`   | Show the **Cache** page to managers, to inspect or clear cached data.                     |
| `config`                    | `true`    | Set `false` to hide the **Configuration** editor. You can still edit `.pages.yml` in Git. |

## Content merging

> [!CAUTION]
> By default, saving a structured file removes keys the form doesn’t describe. Files using [field-based localization](/docs/configuration/localization/#languages-in-one-file) (`i18n.scheme: fields`) already preserve unconfigured object keys, even when merging is off.

To keep unconfigured keys in other existing objects, enable `settings.content.merge`. This setting applies to all collections and files in `.pages.yml`. If you already have a `settings` section, add `merge: true` under its `content` key.

```yaml
settings:
  content:
    merge: true
```

Merging preserves unconfigured keys in existing objects. Clearing a configured field still removes its value. Arrays are replaced as a whole, so include every key you need in each item. Merging does not apply to files whose top level is a list.

## Commit messages

Default templates:

| Operation | Template                                        |
| --------- | ----------------------------------------------- |
| `create`  | `Create {path} (via Pages CMS)`                 |
| `update`  | `Update {path} (via Pages CMS)`                 |
| `delete`  | `Delete {path} (via Pages CMS)`                 |
| `rename`  | `Rename {oldPath} to {newPath} (via Pages CMS)` |

Tokens:

| Token                                                      | Value                                    |
| ---------------------------------------------------------- | ---------------------------------------- |
| `{action}`                                                 | `create`, `update`, `delete` or `rename` |
| `{path}`, `{filename}`                                     | The file's path, or just its name        |
| `{oldPath}`, `{newPath}`, `{oldFilename}`, `{newFilename}` | For renames                              |
| `{name}`                                                   | The content or media `name`              |
| `{owner}`, `{repo}`, `{branch}`                            | The repository and branch                |
| `{userName}`, `{userEmail}`                                | The editor, when known                   |

`commit` can also be set on a [collection or file](/docs/configuration/content/#keys) or a [media library](/docs/configuration/media/#keys) to override the author and message templates. Only collections and files can override `allowCustomMessage`:

```yaml
media:
  - name: images
    input: public/images
    output: /images
    commit:
      templates:
        create: 'media: add {filename}'
```

## Commit identity

`commit.identity` sets who appears on commits:

- `app` (default): managers' commits show their GitHub account; collaborators' commits show the GitHub App.
- `user`: every commit shows the editor's name and email.

Use `user` when you want collaborators' names in your Git history.

## Website URLs

Set `settings.site.url` to your website's base URL. Each collection or file with a `site.path` then gets an **Open page** link for saved entries.

```yaml
settings:
  site:
    url: https://example.com

content:
  - name: about
    type: file
    path: content/about.md
    site:
      path: /about/
    fields:
      - name: title
        type: string
  - name: posts
    type: collection
    path: content/posts
    site:
      path: /blog/{fields.slug}/
    fields:
      - name: slug
        type: string
```

For separate sites per branch, replace the single URL with a map.

```yaml
settings:
  site:
    branches:
      main:
        url: https://example.com
        environment: production
      '*':
        url: https://{branch-slug}.example.com
        environment: preview
```

Exact branch names take priority. The optional `*` handles other branches. `{branch-slug}` lowercases the name, replaces each run of characters outside ASCII letters and digits with a hyphen and trims surrounding hyphens. For example, `Feature/New_Post` becomes `feature-new-post`. Check your host's naming rules before using the fallback.

Use HTTPS, or HTTP on localhost for development. A directory in the base URL stays in the link. For example, `https://example.com/docs` and `/about/` produce `https://example.com/docs/about/`.

The page path starts with `/`. You can insert `{filename}` (including extension), `{basename}` (without extension), `{locale}` and saved fields such as `{fields.slug}`. Each value represents one URL segment. In the raw editor, use a fixed path or filename tokens such as `/blog/{basename}/`. Raw files have no parsed fields, so a path containing `{fields.slug}` hides the link and deployment status. A missing value or branch URL hides the link. Changing a field in a draft leaves the link unchanged until you save. Your site may still need to rebuild after saving.

Set an optional `environment` alongside each `url` to [track deployment status](/docs/guides/deployment-status/) on Hosted Pro. For one website, use `settings.site.environment`. Use the name reported by GitHub Deployments. Environment names ignore case. Branch names are case-sensitive. Leave it out for a link without status checks. The link works without a script or deployment integration.
