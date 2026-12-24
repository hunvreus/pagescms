---
title: Deploy with Node.js
description: Run Pages CMS on a server or container with SQLite or libSQL.
---

Start from a project created with the Node.js target. See [Run locally](/docs/self-hosting/).

## 1. Register a production GitHub App

```bash
npm run setup:github-app -- --base-url cms.example.com
```

The setup helper writes the GitHub App credentials, `CRYPTO_KEY` and `BETTER_AUTH_SECRET` to `.env.production.local`. Move them to your host's secret store. Keep both secrets stable across deployments.

## 2. Set environment variables

In your host's secret store, set:

- `BETTER_AUTH_URL` to your public URL, such as `https://cms.example.com`.
- `BETTER_AUTH_SECRET` and `CRYPTO_KEY` to the values from setup. For a new manual installation, generate each separately with `openssl rand -base64 32`.
- `DATABASE_URL` to a file on persistent storage, such as `file:/var/lib/pagescms/pagescms.db`, or a `libsql://` URL with `DATABASE_AUTH_TOKEN`.
- `ADMIN_EMAILS` to your verified sign-in email for instance-wide Admin access. Separate multiple addresses with commas; if unset, no one is an instance administrator.

- `PAGESCMS_MEDIA_MAX_BYTES` (optional): overrides the `20971520` byte (20 MiB) default for server-proxied media uploads (GitHub Contents API caps files at 100 MB, and recommends under 50 MB).

See [Environment variables](/docs/self-hosting/environment-variables/) for the rest. Back up the database.

## 3. Build and start

```bash
npm install
npm run migrate
npm run build
npm start
```

The app listens on port 3000. Change it with `npm start -- --port 8080 --host 0.0.0.0`. Run it under a process manager such as systemd or PM2.

## 4. Add a reverse proxy

Terminate HTTPS at the proxy and forward to the app's port. The proxy must **overwrite** `X-Forwarded-For` with the client IP, since sign-in rate limits rely on it. Don't expose the app's port directly.

Open your URL and sign in with GitHub.

## Docker Compose

The Node.js starter includes a Dockerfile, Compose file and `.dockerignore`. Use them for a single instance with SQLite. For an existing Node project, copy those three files from a fresh Node starter. Keep your own configuration and credentials.

1. Run `npm install` in the project directory to create `package-lock.json`. Commit the lockfile alongside the Docker files. If your configuration imports local files outside `src/` or `plugins/`, allow those paths in `.dockerignore` too.
2. Register the GitHub App as described above. In `.env.production.local`, keep the GitHub App credentials and set `BETTER_AUTH_URL` to the public HTTPS URL. Keep the `BETTER_AUTH_SECRET` and `CRYPTO_KEY` values from setup. Add `ADMIN_EMAILS` if needed. Keep this file out of Git.
3. Run `docker compose up -d --build` and check `docker compose logs cms`. The container runs migrations before starting the server. Compose mounts the named volume `cms-data` at `/data` and sets `DATABASE_URL=file:/data/pagescms.db`, overriding the environment file.
4. Check `curl -I http://127.0.0.1:3000/` on the host. Configure the reverse proxy as above, open the public URL and sign in. A proxy running in the same Docker network can use `http://cms:3000`.

On a host that builds the Dockerfile directly, supply the same environment variables at runtime, route traffic to port 3000 and mount a persistent volume writable by the container's `node` user at `/data`. The Dockerfile defaults to SQLite there.

Before upgrading, stop the service and back up the volume. Rebuild with `docker compose up -d --build`. To roll back, restore the previous project files, lockfile and matching database backup before rebuilding. `docker compose down` keeps the volume. Adding `-v` deletes it.
