# Writing public documentation

Write in `docs/public/`. Put shared behavior in core and hosted features in hosted. Keep operating procedures and implementation details in development docs. The website renders both products' pages.

Start with what the reader can do. For setup and upgrades, give prerequisites, steps and a way to verify success. Use sentence case, short working examples and links where readers need them. Avoid speculative troubleshooting, generic related links and bold text in callouts.

## Page metadata

Give each page a title and a search description. Write the introduction separately.

- Set `availability: hosted` on every hosted-only page, including free features. For a shared page with a hosted subsection, label that section inline instead.
- Set `plan: pro` only when the primary feature requires Pro. Explain partial limits or paid subsections inline. Omit the key for free features, overviews and billing.
- These flags are independent. A free hosted page has only the availability flag.

```yaml
---
title: Cloud storage
description: Connect project media to S3-compatible storage.
availability: hosted
plan: pro
---
```

## Navigation and verification

Register pages in `docs/public/docs.json` unless intentionally unlisted. Keep Fields at the top level and editing tasks in Guides. Slugs must resolve in the owning repository. Give each group a stable, unique ID. To extend a core group, match its ID, parent and properties. The website appends hosted entries after core entries.

Run `pnpm reference:build` and `pnpm reference:check`. Never edit generated reference files. To verify the combined site, build both products' references against the same core version, then run `npm test`, `npm run build` and `npm run check:build` in the website. Check navigation, availability notices and Markdown exports for the changed pages.
