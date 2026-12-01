---
title: Invite collaborators
description: Give people access to edit content by email, without a GitHub account.
---

Collaborators edit content and media in one repository. They don't need a GitHub account or access to the repository itself. Only managers can invite them: people signed in with GitHub who have write access to the repository.

In **Open a project**, select the repository owner to see the projects shared with you. In Account settings, **Shared projects** lists projects where you’re a collaborator, and **Installations** lists Pages CMS GitHub App installations available through your connected GitHub account.

## Invite someone

1. Open the project and go to **Collaborators**.
2. Choose **Invite collaborator** and enter one or more email addresses.
3. Send the invitations.

By default, you can invite up to 50 people at once. Each UTC day, the limits are 100 invitations per sender across projects and 200 per repository across senders. Self-hosted operators can [change these limits](/docs/self-hosting/environment-variables/#collaborator-invitations).

Each person gets an email with a link to the project. They must sign in with the address that received the invitation. Collaborator access lasts until they leave or you remove them.

Before inviting your team, invite yourself at a second address and make a test edit to check what a collaborator sees.

## What collaborators can do

Collaborators can edit, create, rename and delete the content and media that `.pages.yml` exposes. They can also run actions configured for the project. Changing the configuration, inviting others and managing the cache require repository management access. To restrict what they can do:

- Turn off create, rename or delete for specific content with [`operations`](/docs/configuration/content/#operations).
- On hosted Pro projects, assign [roles](/docs/guides/roles/) to limit them to specific branches, collections, files, media and actions.

Collaborator writes also exclude the repository’s `.github/` directory and Git metadata, even if the project configuration includes those paths.

## Remove access

To leave a project, go to **Account → Shared projects**, choose **Leave** beside the repository, and confirm. This removes your collaborator access across all branches. You’ll need a new invitation to rejoin. Any access you have through GitHub still applies.

People with GitHub write access can also remove someone from **Collaborators**. Past commits stay in the repository history.

## Who appears as the commit author

Collaborators save through the repository's GitHub App installation, so their commits come from the app by default. To record the editor's name and email on the commit, set [`commit.identity: user`](/docs/configuration/settings/#commit-identity).

## Self-hosted instances

Invitations need the GitHub App credentials and `CRYPTO_KEY`, plus a sign-in method that doesn't require GitHub, such as email codes or Google, so invited people can sign in. See [environment variables](/docs/self-hosting/environment-variables/). Collaborators are stored in the application database, not in `.pages.yml`; to move them from 2.x, see [Upgrading](/docs/self-hosting/upgrading/#2-move-collaborators).
