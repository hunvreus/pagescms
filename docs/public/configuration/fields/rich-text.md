---
title: Rich text
description: A visual editor for formatted content, saved as Markdown or HTML.
---

A visual editor for formatted content, with a **Source** mode for the raw Markdown or HTML. Both modes edit the same value.

Add this field under `fields` in `.pages.yml`:

```yaml
- name: body
  type: rich-text
```

Content is saved as Markdown by default. As the `body` field of a Markdown file, it's the text below the front matter. As any other field, it's a string:

```yaml
intro: 'Welcome to **our** site.'
```

## Options

| Option       | Description                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `format`     | `markdown` (default) or `html`.                                                                    |
| `switcher`   | `false` to hide the Editor/Source switch.                                                          |
| `media`      | The [media library](/docs/configuration/media/) for inserted images, or `false` to disable images. |
| `path`       | Folder to open first when inserting an image, as a repository path inside the library's `input`.   |
| `extensions` | Allowed image extensions.                                                                          |
| `maxsize`    | Maximum uploaded image size, in bytes or units such as `500KB` or `2MB`.                           |
| `rename`     | Rename uploads: `false`, `safe` (or `true`) or `random`.                                           |
| `snippets`   | Reusable content editors insert with `/`. See [Snippets](#snippets).                               |
| `html`       | Which HTML elements to keep, unwrap or drop. See [HTML elements](#html-elements).                  |
| `preserve`   | Template syntax to keep verbatim during visual edits. See [Template syntax](#template-syntax).     |

## Tables

Type `/table` in the visual editor to insert a table. Hover over the table or place the cursor in a cell to reveal the **+** buttons. The right button adds a column and the bottom button adds a row.

Right-click a cell or press **Shift+F10** to select, insert, move or delete rows and columns. You can also align a column or sort rows by its values. Sorting keeps the header in place and moves each row as a unit. Tables with merged cells have fewer options.

Drag across cells to select a range. The outline surrounds the entire selection.

## GitHub alerts

Markdown fields recognize GitHub alerts automatically. Start a quote with `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` on its own line:

```markdown
> [!TIP]
> Save your changes before switching branches.
```

Use **Source** to set the alert type. Its body stays editable in the visual editor. For a literal marker inside a quote, write `> \[!NOTE\]` in Source.

## Template syntax

If your site uses Hugo shortcodes in a rich-text field, enable the preset on that field:

```yaml
- name: body
  type: rich-text
  options:
    preserve:
      - hugo-shortcodes
```

The visual editor keeps shortcode tags such as `{{< embed … >}}` and `{{% note %}}` intact, including line breaks, URLs and quoted arguments. You can edit the prose between opening and closing tags. Switch to **Source** to edit the tags themselves. This works in Markdown and HTML fields.

Shortcodes can supply Markdown link and image destinations, including `[Docs]({{< ref "docs/intro.md" >}})`. Compact tags such as `{{<highlight go>}}` and escaped tags such as `{{</* note */>}}` are supported. Shortcodes can also appear in link labels. Common compact forms such as `{{<figure src="a.png">}}` and `{{<br>}}` keep their spelling. The editor adds a space after `{{<` for tags or attributes that could activate HTML, such as `{{<button …>}}`.

For other template syntax, specify the literal opening and closing strings. For Liquid, configure both pairs to preserve output expressions such as `{{ page.title }}` and control tags such as `{% if page.featured %}` and `{% endif %}`. The prose between tags stays editable:

```yaml
options:
  preserve:
    - { start: '{{', end: '}}' }
    - { start: '{%', end: '%}' }
```

The longest opening string matches first. A custom pair ends at its first closing string, even inside quotes. Choose the Hugo preset for quoted shortcode arguments. Use **Source** for nested custom expressions, Liquid raw blocks, or templates containing HTML markup. Multiline Hugo tags within prose or list items preserve paragraph breaks and list indentation. Paired tags around a paragraph keep its line breaks. Use **Source** for exact spacing around Markdown block elements such as headings or lists.

## Snippets

Snippets give editors pre-built content, such as a callout, to insert by typing `/` and searching for its label:

```yaml
- name: body
  type: rich-text
  options:
    html:
      keep: [div.callout]
    snippets:
      - label: Callout
        source: |
          <div class="callout">
            <p>Your message.</p>
          </div>
```

| Snippet key | Description                                                                              |
| ----------- | ---------------------------------------------------------------------------------------- |
| `label`     | **Required.** Name shown in the `/` menu.                                                |
| `source`    | **Required.** The content to insert. Use a YAML block scalar (`\|`) to keep line breaks. |
| `format`    | `markdown` or `html`, if the source isn't in the field's format.                         |

HTML wrappers in a snippet must also be listed in `html.keep`, or they're removed on insert.

## HTML elements

The visual editor understands standard formatting: headings, lists, links, images, tables and so on. Other HTML, such as a `<div class="callout">`, is shown as a block you edit in source mode. `html` lets you change that per element, using CSS selectors:

```yaml
options:
  html:
    keep: [div.callout, details, summary]
    strip: [span.legacy]
    drop: [.internal-note]
    attributes: [data-kind]
```

| Key          | Effect                                                                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `keep`       | Keep the element and make its content editable. Supports `div`, `section`, `article`, `aside`, `header`, `footer`, `details`, `summary` and definition lists (`dl`). |
| `strip`      | Remove the element but keep its text.                                                                                                                                |
| `drop`       | Remove the element and its content.                                                                                                                                  |
| `embeds`     | Enable [embeds](#embeds) from selected providers and domains. Defaults to `false`.                                                                                   |
| `attributes` | Extra attributes to keep on kept elements, such as `data-kind`. Classes, IDs and standard attributes are kept already.                                               |

`drop` takes precedence over `strip`, and `strip` over `keep`. Rules apply when content is opened in the visual editor; switching to source and back doesn't change stored content. The visual editor removes scripts, event handlers, inline styles and form controls from editable HTML. Existing iframes can retain their original attributes in the file, including inline styles, even when the preview omits them. Inspect the saved HTML in **Source**. [New embeds](#embeds) are built from approved attributes.

With `format: markdown`, ordinary content stays Markdown and kept elements are saved as HTML inside it.

## Embeds

By default, the visual editor shows a placeholder for existing iframes and preserves their source. To insert new embeds, allow specific providers or exact hostnames on the field.

```yaml
- name: body
  type: rich-text
  options:
    html:
      embeds:
        providers: [youtube, vimeo, spotify, openstreetmap]
        domains: [maps.example.org]
```

Paste a supported HTTPS link on an empty line and choose **Embed**. Dismiss the menu to keep the link. You can also type `/embed` and enter the link or a single iframe. Searching for an enabled provider such as `/youtube` finds the same command. Pasting an iframe on an empty line inserts a code block unless you choose **Embed**.

- `providers` converts YouTube, Vimeo and Spotify links to player URLs. For OpenStreetMap, copy the iframe from **Share → HTML**. Only the official `https://www.openstreetmap.org/export/embed.html` endpoint gets a map preview with its own origin.
- `domains` accepts direct embed URLs. Use exact hostnames without schemes, paths, ports or wildcards. Include each subdomain separately. Only add sites you trust.
- Omit `embeds` or use `embeds: false` to disable insertion. Existing iframes remain in the file. Explicit `drop` and `strip` rules take precedence.
- Allowed block embeds load automatically as they approach the viewport. Set `autoLoad: false` under `embeds` to wait until you click **Load preview** before contacting a provider or custom host. This setting only affects the editor. Inline and unapproved iframes show a placeholder.

Custom frames run in a sandbox and some sites block embedding. Choose **Source** to inspect the actual iframe in your Markdown or HTML. The editor builds new frames from the approved URL, title and dimensions, discarding other pasted attributes. Your site must support raw HTML and permit the frame source.

These settings control the visual editor. Review source edits and existing markup before publishing. Your site controls which HTML it renders.

## Good to know

- Markdown comments and component tags such as `<Callout />` are shown as source blocks and preserved. Complex MDX, such as expressions or object props, should be edited in source mode.
- Simple SVG icons display in the editor; scripts and external resources inside them are removed.
