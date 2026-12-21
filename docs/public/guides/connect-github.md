---
title: Connect GitHub
description: Link GitHub to your Pages CMS account and resolve connection errors.
---

Open **Account → Sign-in methods** and choose **Connect** next to GitHub. Authorize Pages CMS in GitHub. When you return, check that the GitHub row shows your username or **Connected**. You can now use GitHub to sign in to this same Pages CMS account.

If the connection fails, you stay signed in to your current Pages CMS account.

## The email addresses don’t match

Compare the email under **Sign-in methods** with the email GitHub provides. GitHub may use your public profile email or, if that’s private, your primary email. Check that you authorized the intended GitHub account and that the address matches your Pages CMS email.

If you use different addresses and only need to edit content, ask a project manager to [invite you as a collaborator](/docs/guides/collaborators/) using your Pages CMS email.

## GitHub is already connected to another account

To use the account that’s already connected, save your work, sign out of Pages CMS and choose **Sign in with GitHub**. Your original account and its shared projects stay separate. Signing in doesn’t merge accounts or transfer permissions.

## GitHub couldn’t verify your email

Check your [GitHub email settings](https://github.com/settings/emails) and verify the matching address. If it’s already verified, check that the Pages CMS GitHub App has permission to read your email addresses. On a self-hosted instance, ask your administrator to check the [GitHub App configuration](/docs/self-hosting/github-app/).

## The connection still fails

Choose **Connect** again and complete the authorization. If your instance restricts sign-in, ask the administrator whether your address is allowed.

If GitHub is connected but a repository is missing, check **Account → Installations**. Confirm that the GitHub App has access to the repository and that you have write access.
