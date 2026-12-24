---
title: Edit content
description: Find, edit, create and save content in Pages CMS.
---

For editors working on a project someone else has set up.

## Find your content

Sign in at the address your team gave you. If you were invited by email, use that address. Open the project and check the branch menu: you edit one branch at a time, usually `main`.

The sidebar lists what you can edit:

- **Collections** hold many entries of one kind, such as posts or products.
- **Files** are single pages or settings, such as the home page.
- **Media** libraries hold images and documents.

If something is missing, ask whoever manages the project.

## Edit and save

1. Open an entry or a file.
2. Change the fields. Errors show under each field.
3. Choose **Save**.

Each save is a commit. When it reaches the live site depends on how the site is deployed.

- **Drafts.** Unsaved changes stay in your browser, so you can close the tab and come back. Open the editor’s **Draft** badge or the draft’s menu in **Overview → Drafts** to download or discard it. If the entry has moved or been deleted, **Page not found** also offers these actions when it finds a matching draft in this browser. Drafts don't sync to your other devices. If the configuration changes and a draft can’t be restored, you can keep editing. Open the red **Draft** button to download or discard the previous draft without affecting your current edits.
- **Conflicts.** If someone else saved the same file while you were editing, Pages CMS shows the conflicting fields. Pick a version for each, then save.
- **Rich text.** Switch between **Editor** and **Source**; both edit the same content. Type `/` to insert blocks and snippets.

## Create, rename and delete

Choose **New entry** in a collection to create one. The collection’s filename template determines the name. For example, `{primary}.md` uses the collection’s primary field. Choose **Duplicate** from a collection row or an open entry’s menu to start a draft with its saved content. Choose **Create entry** to save it. If the filename already exists, Pages CMS adds the next numeric suffix, such as `hello-1.md`. The primary field keeps its value. Images and other media keep their existing references. The menu also lets you rename or delete an entry.

Renaming or deleting doesn't update links to the file elsewhere on the site.
