---
title: Quick start
description: Connect a GitHub repository, describe its content and save your first edit.
---

You need write access to a GitHub repository. Self-hosting? [Set up your instance](/docs/self-hosting/) first and sign in to it instead.

## 1. Open your repository

1. Sign in at [app.pagescms.org](https://app.pagescms.org) with GitHub.
2. Install the GitHub App on the account or organization that owns the repository.
3. Search for the repository by name and open it. On later visits you can also pick it from your recent projects.

Already signed in with email or Google? Open **Account → Sign-in methods** and choose **Connect** next to GitHub. Your verified GitHub email must match your Pages CMS email. [Troubleshoot a GitHub connection](/docs/guides/connect-github/).

Starting a new site? Choose **Browse templates** in Projects and pick a framework or open the [Astro blog template](https://app.pagescms.org/?template=astro-blog). Check the selected GitHub account. Under **Name**, enter a repository name that’s unique within that account. Leave **Make this repository private** on unless you want a public repository. Choose **Create site**. The new repository includes a `.pages.yml` file, so you can [skip to your first edit](#4-save-and-edit).

On a self-hosted instance, use the same path (`/?template=astro-blog`) on your own domain. Your [GitHub App](/docs/self-hosting/github-app/) needs permission to create repositories from templates.

## 2. Describe your content

For a working example, see [Astro](/docs/integrations/astro/), [Hugo](/docs/integrations/hugo/), [Jekyll](/docs/integrations/jekyll/) or the other frameworks in **Guides → Frameworks**.

### Set up with a coding agent

If your agent supports skills, run this command in your site’s repository and select the agent you use.

```bash
npx skills add hunvreus/pagescms --skill pages-cms
```

Ask your agent to set up Pages CMS for the posts and images in your site. Review the paths and fields before committing. You can also paste this prompt directly into Claude Code, Cursor or Codex.

```text
Read https://pagescms.org/docs/reference.md. Then inspect this repository, find where its content and media live, and write a .pages.yml at the root so editors can manage them in Pages CMS. Use only the fields and options documented there and keep existing files where they are. When you are done, ask me to review and commit .pages.yml, then open an existing entry in Pages CMS to check the configuration.
```

After committing the configuration, continue to [step 4](#4-save-and-edit).

### Configure it manually

Open one of the files you want to edit, such as a blog post:

```markdown title="content/posts/hello-world.md"
---
title: Hello world
date: 2026-03-01
cover: /uploads/hello.jpg
---

Welcome to the blog.
```

Each front matter key becomes a field, and the text below becomes `body`. Open **Configuration** in Pages CMS and describe the folder:

```yaml title=".pages.yml"
content:
  - name: posts
    label: Posts
    type: collection
    path: content/posts
    fields:
      - name: title
        type: string
      - name: date
        type: date
      - name: cover
        type: image
      - name: body
        type: rich-text
```

## 3. Tell it where media goes

Find an existing image in the repository and how your content refers to it:

| Framework                | File in the repository | In content          | `input`          | `output`      |
| ------------------------ | ---------------------- | ------------------- | ---------------- | ------------- |
| Astro, Next.js, Eleventy | `public/uploads/a.jpg` | `/uploads/a.jpg`    | `public/uploads` | `/uploads`    |
| Hugo                     | `static/images/a.jpg`  | `/images/a.jpg`     | `static/images`  | `/images`     |
| Jekyll                   | `assets/img/a.jpg`     | `/assets/img/a.jpg` | `assets/img`     | `/assets/img` |

Add it to `.pages.yml`:

```yaml
media:
  input: public/uploads
  output: /uploads
```

Save the configuration in Pages CMS.

## 4. Save and edit

Open a collection in Pages CMS, such as **Posts** in the example above. Check that an existing entry shows the right values, then edit it and choose **Save**. The change is committed to the branch, and your site rebuilds as it does for any other push.

## Next

- [Fields](/docs/configuration/fields/): every field type.
- [Collections and files](/docs/configuration/content/): single files, groups and filenames.
- [Invite collaborators](/docs/guides/collaborators/).
