//  @ts-check

/** @type {import('prettier').Config} */
const config = {
  semi: false,
  singleQuote: true,
  trailingComma: 'all',
  // A regex ending in $ followed by a single quote corrupts the Markdown export.
  overrides: [
    {
      files: 'docs/public/configuration/fields/index.md',
      options: { singleQuote: false },
    },
  ],
}

export default config
