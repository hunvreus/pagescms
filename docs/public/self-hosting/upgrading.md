---
title: Upgrading
description: Upgrade an existing self-hosted Pages CMS installation and apply database migrations safely.
---

## Upgrade an existing instance

1. Read the [release notes](https://github.com/hunvreus/pagescms/releases) for your target version. Check for plugin API changes and any required migration order.
2. Back up the application database and verify that you can restore it. Keep your existing configuration, encryption keys and database bindings.
3. Update the `pagescms` dependency and lockfile in your application. Build and test with your plugins enabled.
4. Deploy the new build and apply migrations in the order specified for that release. Building the app does not run migrations. The [Docker starter](/docs/self-hosting/node/#docker-compose) runs them automatically each time the container starts, so back up the volume before starting the new image. For other deployments, run the migration command yourself unless your deployment already does so.
5. Check `/api/health`, sign in and open an existing project. Verify that a collaborator still has the expected access.

## From 3.0.1 to 3.1.0

Version 3.1.0 works with the existing schema. Deploy it to every running instance before applying the cleanup migration. The migration drops `collaborator_invite` and `deployment_settings`. A running 3.0.1 instance can still query the old schema.

Run `npm run migrate` against the intended Node database or `npm run migrate:remote` for the deployed Cloudflare D1 database. If you need to roll back to 3.0.1 after applying the migration, restore a compatible schema before restarting the old version.
