---
title: Environment variables
description: Every environment variable a self-hosted Pages CMS instance reads.
---

Locally, Pages CMS reads `.env.local`. In production, set variables in your host's secret store.

Generate secrets with `openssl rand -base64 32`. Keep `BETTER_AUTH_SECRET` and `CRYPTO_KEY` stable: changing them signs everyone out and makes stored credentials unreadable.

## Required

| Variable             | Description                                                                                    |
| -------------------- | ---------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET` | Secret for sessions and encrypted tokens. At least 32 characters.                              |
| `BETTER_AUTH_URL`    | The app's public URL, for example `https://cms.example.com`. Locally, `http://localhost:3000`. |
| `DATABASE_URL`       | SQLite or libSQL URL. Locally, `file:.data/pagescms.db`. Not used on Cloudflare.               |

## GitHub App

Written for you by the [setup helper](/docs/self-hosting/github-app/).

| Variable                                           | Description                                                                   |
| -------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GITHUB_APP_NAME`                                  | The app's name on GitHub                                                      |
| `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` | Sign-in with GitHub                                                           |
| `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY`          | Repository access through installations                                       |
| `GITHUB_APP_WEBHOOK_SECRET`                        | Verifies webhook deliveries                                                   |
| `CRYPTO_KEY`                                       | Encrypts stored GitHub credentials. Required with the App ID and private key. |

## Other sign-in methods

Optional. Collaborators without a GitHub account need at least one.

| Variable                                   | Description                                                                   |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Sign-in with Google                                                           |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`      | Sign-in with a one-time email code, sent through [Resend](https://resend.com) |

Other email providers need a [plugin](/docs/extending/plugins/).

## Collaborator invitations

These optional deployment settings accept positive integers. Daily counts reset at 00:00 UTC. Each batch must fit within both remaining daily allowances.

| Variable                                 | Default | What it limits                                      |
| ---------------------------------------- | ------: | --------------------------------------------------- |
| `PAGESCMS_INVITE_BATCH_LIMIT`            |      50 | Recipients in one invitation batch                  |
| `PAGESCMS_INVITE_SENDER_DAILY_LIMIT`     |     100 | Invitations per sender across repositories each day |
| `PAGESCMS_INVITE_REPOSITORY_DAILY_LIMIT` |     200 | Invitations per repository across senders each day  |

## Database and administration

| Variable                                          | Description                                                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_AUTH_TOKEN`                             | Token for a remote libSQL database, such as Turso                                                                          |
| `CACHE_DATABASE_URL`, `CACHE_DATABASE_AUTH_TOKEN` | Optional separate database for the rebuildable repository cache                                                            |
| `PAGESCMS_REQUIRE_ACCESS_POLICY`                  | Set to `true` to require an access-policy plugin at startup. Default `false`.                                              |
| `ADMIN_EMAILS`                                    | Comma-separated verified sign-in emails for instance-wide Admin access. Unset: no instance administrators.                 |
| `PAGESCMS_DEFAULT_LANGUAGE`                       | Fallback interface and email language: `en` (default), `fr`, `es`, `pt-BR`, `zh-CN`, `de`, or `ja`.                        |
| `PAGESCMS_MEDIA_MAX_BYTES`                        | Maximum byte size for server-proxied (non-S3) media uploads. Default `20971520` (20 MiB).                                  |
| `SESSION_CACHE_SECONDS`                           | How long a session is trusted before it's rechecked. Default `60`. A revoked session can keep working for up to this long. |

The instance default applies when there is no supported user, cookie, or browser language. Email to a recipient without a saved preference also uses it. Set this variable to the previous Admin default when upgrading; the database value is no longer read.

On Cloudflare Workers, the database is the `DATABASE` D1 binding, with an optional `CACHE_DATABASE` binding, instead of URLs.

Administrators can manage sign-in rules under **Admin → Sign-in access**. Add email addresses, domains, or regular expressions; an empty list permits all users to sign up and sign in. Rules apply to email-code, GitHub, and Google sign-ins. Changing a rule affects new sign-ins; existing sessions remain active until revoked. Include an administrator's email or domain before restricting the list: `ADMIN_EMAILS` grants Admin access but does not bypass sign-in rules.

The Admin dashboard shows 10 sign-in rules, users or repositories per page in each list. Use the corresponding search field to find a specific entry.

## Image previews

Choose one provider below and set its variables for the whole installation. Leave both unset to load original files directly. Pages CMS only resizes previews of JPEG, PNG, WebP and AVIF files stored in GitHub. Downloads, files in Git and saved content stay unchanged.

- `IMAGE_RESIZE_URL` keeps the whole image visible. The rich-text editor requests a width of 1440 pixels.
- `IMAGE_COVER_URL` crops images to fill collection and media lists (64 × 64), image fields (224 × 224) and the media grid (384 × 216). If you set only `IMAGE_RESIZE_URL`, these views crop in the browser. If you set only `IMAGE_COVER_URL`, rich text uses the original.

Pages CMS substitutes `{width}`, `{height}` (cover only) and the source URL. Use `{url}` for a percent-encoded URL or `{rawUrl}` for the original URL. The browser requests the result directly. Use HTTPS outside local development. Templates cannot sign individual requests.

> [!WARNING]
> These examples assume public files. The settings also apply to private repositories. The service receives temporary GitHub file tokens, and logs or cached previews can outlive those tokens. For private files, use a service that checks access before serving cached images and protects its logs. Otherwise, leave both variables unset. Keep secrets out of templates.

### imgproxy

Replace `images.example.com` with your [imgproxy host](https://docs.imgproxy.net/usage/processing). On that host, set [`IMGPROXY_ALLOWED_SOURCES`](https://docs.imgproxy.net/configuration/options) to a repository prefix such as `https://raw.githubusercontent.com/OWNER/REPO/`. Keep the trailing slash.

```dotenv
IMAGE_RESIZE_URL="https://images.example.com/unsafe/rs:fit:{width}:0/plain/{url}@webp"
IMAGE_COVER_URL="https://images.example.com/unsafe/rs:fill:{width}:{height}:1/plain/{url}@webp"
```

The `unsafe` path is for an unsigned instance behind access controls. If your instance requires [URL signatures](https://docs.imgproxy.net/usage/signing_url), use a server-side signing proxy or a custom delivery provider.

### Cloudflare Images

Enable [URL transformations](https://developers.cloudflare.com/images/optimization/transformations/url/) on your Cloudflare domain and [allow the source](https://developers.cloudflare.com/images/optimization/transformations/sources/) `raw.githubusercontent.com`. Limit the allowed path to your repository where possible. Replace `images.example.com` with that Cloudflare domain.

```dotenv
IMAGE_RESIZE_URL="https://images.example.com/cdn-cgi/image/width={width},fit=scale-down,format=webp/{rawUrl}"
IMAGE_COVER_URL="https://images.example.com/cdn-cgi/image/width={width},height={height},fit=cover,format=webp/{rawUrl}"
```

### Netlify Image CDN

Allow [remote images](https://docs.netlify.com/build/image-cdn/overview/) in the Netlify site's `netlify.toml`. Replace `OWNER/REPO` with your GitHub repository and redeploy the site.

```toml
[images]
  remote_images = ['https://raw\.githubusercontent\.com/OWNER/REPO/.*']
```

Replace `your-site.netlify.app` with the site's hostname.

```dotenv
IMAGE_RESIZE_URL="https://your-site.netlify.app/.netlify/images?url={url}&w={width}&fm=webp"
IMAGE_COVER_URL="https://your-site.netlify.app/.netlify/images?url={url}&w={width}&h={height}&fit=cover&fm=webp"
```

### Cloudinary

In your Cloudinary security settings, allow [unsigned image fetches](https://cloudinary.com/documentation/fetch_remote_images) and add `raw.githubusercontent.com` to **Allowed fetch domains**. This allows images from other GitHub repositories too. Replace `YOUR_CLOUD_NAME` with your cloud name.

```dotenv
IMAGE_RESIZE_URL="https://res.cloudinary.com/YOUR_CLOUD_NAME/image/fetch/c_limit,w_{width},f_webp/{url}"
IMAGE_COVER_URL="https://res.cloudinary.com/YOUR_CLOUD_NAME/image/fetch/c_fill,w_{width},h_{height},f_webp/{url}"
```

### Check your setup

Restart Pages CMS and open the browser's Network panel. Browse a GitHub media folder with a JPEG. With both templates set, check for a WebP response at width 384 in the grid and 64 in list view. If a resized preview fails, select **Load original image** to fetch just that file.

## Cache tuning

The defaults suit most instances. Times are in minutes unless the name ends in `_MS`.

| Variable                                     | Default | Description                                                                                                                       |
| -------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `CONFIG_CHECK_MIN`                           | `5`     | Age at which reading `.pages.yml` can trigger a background check                                                                  |
| `CACHE_CHECK_MIN`                            | `5`     | Age at which opening a cached folder rechecks its revision                                                                        |
| `FILE_TTL_MIN`                               | `1440`  | When to rebuild cached listings from scratch. `-1` turns this off.                                                                |
| `BRANCH_HEAD_TTL_MS`                         | `15000` | In-memory cache of branch heads                                                                                                   |
| `REPO_META_TTL_MS`                           | `15000` | In-memory cache of repository metadata                                                                                            |
| `WEBHOOK_PUSH_INCREMENTAL_MAX_FILES`         | `120`   | Above this many changed files, a push marks the affected folders stale instead of updating them file by file. `0` turns this off. |
| `WEBHOOK_PUSH_SCOPED_INVALIDATION_MAX_FILES` | `800`   | Above this many changed files, a push marks the whole branch stale. `0` turns this off.                                           |

To clear a repository’s cache, enable [`settings.cache`](/docs/configuration/settings/) and use its **Cache** page.
