---
title: Docker
description: Run Pages CMS as a container with SQLite on a persistent volume.
---

The published image runs the Node.js target with SQLite. See [Node.js](/docs/self-hosting/node/) for the non-container setup.

## 1. Set up the environment file

From a clone of this repository:

```bash
git clone https://github.com/hunvreus/pagescms.git
cd pagescms
cp .env.docker.example .env
```

## 2. Register a GitHub App

Install Node.js 22.19 or newer and pnpm 10, then run the setup helper from the same clone against the same file:

```bash
pnpm install
pnpm setup:github-app --env .env --overwrite
```

Choose production, enter your public URL, and let it write the credentials to `.env`. It also generates `BETTER_AUTH_SECRET` and `CRYPTO_KEY`. Set `ADMIN_EMAILS` to your verified sign-in email for instance-wide Admin access. See [GitHub App](/docs/self-hosting/github-app/).

## 3. Start

```bash
docker compose up -d
```

The app is available at `http://localhost:3000`. To change the host port, edit the `ports` mapping in `compose.yml`. Migrations run on start; set `RUN_MIGRATIONS="false"` when another job applies them. The database credentials must allow schema changes; if you run multiple replicas, apply migrations once and disable automatic migrations for the rest.

## Persistent data

`/data` holds the SQLite database and cache in the `pagescms-data` volume. Back it up and keep it across upgrades. The container runs as UID 1000; bind-mounted directories must be writable by that user.

```bash
docker compose down       # stop, keep the volume
docker compose down -v    # stop and delete the volume
```

## Reverse proxy

Terminate HTTPS at a proxy such as Caddy or Nginx, set `BETTER_AUTH_URL` to the public URL, and have the proxy overwrite `X-Forwarded-For` with the client IP. By default the Compose file publishes port 3000 on all interfaces; in production, bind it to the proxy host, for example `127.0.0.1:3000:3000`, or restrict it with a firewall. Do not expose it directly.

## Updating

```bash
docker compose pull
docker compose up -d
```

Migrations run on start. Back up the volume and read the [upgrade guide](/docs/self-hosting/upgrading/) before a major upgrade.

## Building the image

```bash
docker build -t pagescms .
```

The image builds the default Node.js deployment. For plugins or custom deployment entries, create a project with `npm create pagescms@latest` and deploy it with the [Node.js guide](/docs/self-hosting/node/).

## Published images

Images are published to GitHub Container Registry under the repository namespace, such as `ghcr.io/hunvreus/pagescms`. The Compose file uses `ghcr.io/hunvreus/pagescms:latest`; edit its `image` tag to pin a release. `main` publishes the `main` and commit tags; stable releases update `latest` and add their version and commit tags. Pull requests build and smoke-test the image without pushing it, and published images are smoke-tested. The package must be public for anonymous pulls; otherwise run `docker login ghcr.io` first.
