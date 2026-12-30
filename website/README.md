# Runóza website

This is an independent static Astro site. Use the Node version from the repository’s `.nvmrc` and run the following in `website/`.

```sh
npm ci --ignore-scripts
npm run typecheck
npm run build
npm run preview -- --host 127.0.0.1 --port 4321
```

Open the [local site](http://127.0.0.1:4321/) and choose a language in the header. With Google Chrome installed and preview running, `npm run check` checks internal links, responsive widths and interactive controls. Use `npm run dev` for layouts. Search is built by Pagefind during the production build.

## Content

- Edit guides in [docs/site](../docs/site) in each locale. Run a fresh build after changing guide sources. `guides.mjs` generates the ignored Starlight collection in `src/content/docs/`. It requires matching file names in all languages and expands `guide:slug/` links for the current locale. Use `guide:` for the documentation home and `guide:install/` for installation. Add new pages to the sidebar in `astro.config.mjs` and link to them from the task index. Keep existing section links working when moving instructions.
- The installation and upgrade markers pull shell examples from the root README and `docs/releases.md`. The source documents remain available on GitHub. Only the public guides and these snippets are imported.
- All marketing text lives in `src/i18n/`. To add a locale, copy `en.ts`, translate the values, set `prefix` and register it in `src/locales.ts`. Create the corresponding guide folder and localized screenshots. Feature metadata in `src/features.ts` associates each item with its guide, topics, placement and optional screenshot. UI text and illustrations use matching keys regardless of ordering.
- The gallery uses screenshots of the web client with synthetic conversations, accounts and settings. Capture each locale separately with an isolated test profile and test API. Keep the four images per locale in `public`. No live account or API is used by the site.
- To pin a published release, run `npm run sync-release -- <tag>` or set `RELEASE_TAG` and run `npm run sync-release` before building. This checks GitHub asset metadata against the published checksums, verifies the deployment files and refreshes `src/release.json`. Desktop archives are not downloaded. Review the diff and run the site checks. Offline builds reuse the pinned manifest for download links, sizes, Docker Compose and `{{release}}` in guides.
- The vector mark is in `src/Ray.astro`, with the installation prompt in `src/Assistant.astro`. Localized prompt paragraphs in `src/i18n/` point to the official repository and the localized documentation. Leave the version, release files and deployment steps to the agent to resolve at install time. Keep the preview and clipboard text identical. `src/mascot.ts` animates the fins and tail and respects pause and reduced motion. The app logo is in `public/mark.png`.

The production output is `website/dist/`, intended for the root of `https://runoza.app/`. Publish only that directory. The website has separate dependencies and does not require the application build.
