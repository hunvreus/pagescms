# Pages CMS

An open-source CMS for GitHub. Edit Markdown, YAML, JSON and media in your browser. Saving content commits the changes to your repository.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/collection-dark.png">
  <img src=".github/images/collection-light.png" alt="Articles in Pages CMS, with thumbnails, authors and publication dates.">
</picture>

## Get started

[Open Pages CMS](https://app.pagescms.org), connect your repository, and add a `.pages.yml` file to define what editors can change. Follow the [quick start](docs/public/quick-start.md) for a working example.

## Self-hosting

Run the setup wizard with Node.js 22.19 or newer.

```sh
npm create pagescms@latest -- my-cms
```

The wizard offers four deployment targets:

- [Node.js](docs/public/self-hosting/node.md)
- [Cloudflare Workers](docs/public/self-hosting/cloudflare.md)
- [Vercel](docs/public/self-hosting/vercel.md) (experimental)
- [Netlify](docs/public/self-hosting/netlify.md) (experimental)

Or run the published container image with [Docker](docs/public/self-hosting/docker.md).

Follow the [self-hosting guide](docs/public/self-hosting/index.md) to run your instance. If you’re moving from 2.x, see the [collaborator migration guide](docs/development/postgresql-migration.md).

## Development

From the cloned repository, use Node.js 22.19 or newer and pnpm 10.

```sh
pnpm install
cp .env.example .env.local
pnpm setup:github-app
```

Choose **Local development** and set `BETTER_AUTH_SECRET` in `.env.local`. See [GitHub App setup](docs/development/authentication.md) for the webhook and credentials.

```sh
pnpm db:migrate
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Run `pnpm validate` to check your changes.

## Documentation

- [Pages CMS documentation](https://pagescms.org/docs/)
- [Configuration reference](docs/public/reference.md)
- [Developer guides](docs/index.md)
- [Changelog](CHANGELOG.md)

## Support the project

- [Sponsor Pages CMS](https://github.com/sponsors/hunvreus)
- [Report an issue](https://github.com/hunvreus/pagescms/issues)
- [Contribute code](https://github.com/hunvreus/pagescms/pulls)
- [Star the repository](https://github.com/hunvreus/pagescms)
- [Join the Discord](https://pagescms.org/chat)

## License

[MIT](LICENSE).
