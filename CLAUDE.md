# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) for working with code in this repository.

## Project overview

Relaton.org is the documentation website for the [Relaton](https://github.com/metanorma/relaton) project — a unified bibliographic data model and tooling for citing technical standards (ISO, IEC, ITU, NIST, IEEE, etc.). The site is built with **Astro 7 + Vite 8 + Tailwind CSS 4 + Vue islands** and deployed as the `relaton-www` Cloudflare Worker.

## Build and serve commands

```bash
# Install dependencies
npm install

# Dev server with hot reload
npm run dev

# Production build
npm run build

# Preview production build
npm run preview

# Unit tests (Vitest: src/lib and worker/)
npm test

# Run the Worker locally over dist/ (record pages, mirrors, sitemaps)
npm run build && npx wrangler dev --local
```

## Content architecture

Pages live in `src/pages/`. Markdown pages declare their layout in frontmatter (`layout: ../../layouts/Docs.astro`); interactive pages are `.astro`/`.mdx` files embedding Vue islands with `client:load` / `client:visible`.

| Section | Location | Purpose |
|---|---|---|
| Home | `src/pages/index.astro` | Landing page — `<HomePage client:load />` island |
| Model | `src/pages/model/` | Information model docs (19 pages + iso-690/ subsection), `Docs.astro` layout with sidebar |
| Flavors | `src/pages/flavors/[flavor].astro` | Dynamic routes over `src/data/flavors.ts`; citation guide markdown read from root `flavors/content/{id}.md` and rendered server-side with `marked` |
| Specs | `src/pages/specs/` | Specification documents (relaton-yaml, relaton-render, cli, ruby, asciibib) |
| Software | `src/pages/software/[gem].astro` | Dynamic routes over `src/data/software.ts`; content from root `software/content/{id}.md` |
| Blog | `src/pages/blog/` | Posts (`BlogPost.astro` layout renders `BlogByline` from frontmatter and emits `BlogPosting` + `BreadcrumbList` JSON-LD from `src/lib/blog-jsonld.ts`; `Page.astro` forwards the `head` slot) + index island. The post `date` is normalised to `T00:00:00Z`, `dateModified` comes from `last-updated.json`, and the default image is `public/og-image.png` (1200×630; override with frontmatter `image`) |
| API | `src/pages/api/index.mdx` | API docs with `<ApiDemo client:visible />` island |
| About / Get Started | `src/pages/about.md`, `src/pages/get-started.md` | `Docs.astro` layout without sidebar |

## Key configuration

- `wrangler.jsonc` — Cloudflare Worker `relaton-www` (serves www.relaton.org). Static assets from `dist/`; the `worker/` script runs first for `/records/*` (except `/records/`) and `/sitemaps/records*`

- `astro.config.mjs` — Astro config: `@astrojs/vue`, `@astrojs/mdx`, `@astrojs/sitemap`, Tailwind via `@tailwindcss/vite`
- `src/styles/global.css` — Tailwind entry + typography plugin + custom-block/diagram styles
- `src/styles/theme.css` — Relaton design system (brand tokens `#1F6CF1` / `#21C197` / `#1C2126`, `--vp-c-*` variables, light/dark)
- `src/layouts/Base.astro` — Site shell: nav, dark-mode toggle, footer, fonts
- `src/layouts/Docs.astro` — Docs shell: section sidebars (`/model/`, `/specs/`) + right-hand outline from Astro headings
- `src/data/*.ts` — TypeScript data (types, flavors 28 entries, software 35 entries, home, api, categories, flavor extensions, posts)
- Root `flavors/content/` and `software/content/` — canonical citation-guide markdown, read at build time

## Vue components

All in `src/components/` (rendered as Astro islands; no VitePress `useData` — data arrives via props or `src/data` imports):
- `HomePage.vue` — Landing hero, stats, layers, org marquee, ecosystem, blog preview
- `FlavorGrid.vue` / `SoftwareGrid.vue` — Searchable/filterable grids
- `FlavorPage.vue` / `SoftwarePage.vue` — Detail pages; receive server-rendered markdown HTML via `content` prop
- `BlogIndex.vue` / `BlogByline.vue` — Blog listing and author/date byline
- `ApiDemo.vue` — Interactive Relaton API demo (hits api.relaton.org). The logic is in `src/lib/api-demo.ts`: a format change fetches the last requested key again with `?format=`, so each format has its own cacheable URL. While a request loads, the previous result stays visible but dimmed, with a spinner in the result header
- `SiteFooter.vue` — Static footer (server-rendered, no hydration)
- `LoadingSpinner.vue` — Shared spinner for loading messages (`ApiDemo`, `RecordExplorer`, `RelationGraph`)
- `GridControls.vue`, `CodeFormatTabs.vue`, `FlavorExtensions.vue` — Shared grid/tabs internals

## Record pages Worker

`worker/handler.ts` routes, with record data from `api.relaton.org`:
- `/records/{encodeURIComponent(key)}/` — the `/records/` shell with a server-rendered summary in `#record-ssr`, title/description/canonical, and schema.org `Dataset` JSON-LD. A key that is not the primary docidentifier gets a 301 to it.
- `/records/{key}.md` — the markdown mirror (with an ISO 690 citation from `/v3/cite`)
- `/sitemaps/records.xml` and `/sitemaps/records/{flavor}-{n}.xml` — 40,000 URLs per shard (the last shard takes up to 50,000), from `/v3/flavors` and the key listing `/v3/documents/keys` (shard n walks n cursor pages)

API failures: a 503 from the API gives 503 "busy"; any other failure gives 502. Each failed subrequest logs one `{"event":"api_error",...}` line with the URL, status and body start; read them with `npx wrangler tail relaton-www`. `api.relaton.org` is a Worker on the same zone, so `wrangler.jsonc` sets `global_fetch_strictly_public` (without it, the fetch fails with Cloudflare error 1042).

Record field logic (`primaryDocid`, `publisherLinks`, `recordPath`, ...) lives in `src/lib/record.ts`; `RecordExplorer.vue` and the Worker share it. Provenance (the source repository and the index date, from `/v3/flavors` `repo` and `indexed_at`) uses `sourceRepositoryUrl` and `indexedDate`; it shows on the record page, in the Explorer, in the `.md` mirror and in the JSON-LD (`isBasedOn`, `dateModified`).

The Record Explorer search (`src/lib/search.ts`) sends a query that contains a digit to `/v3/resolve` first (ranked identifier candidates), then fills up to 10 hits from `/v3/documents` `items` and `fuzzy_hits`. `/v3/documents` alone sorts by key, so `ISO 9001` would not appear. Queries without a digit skip `/v3/resolve`, because a failed parse there is logged as a grammar miss. A 503 with no hits shows "busy"; another failure shows "did not answer". An edit of the search text closes the open record (and the `#record-ssr` summary); the URL then goes to `/records/` with `?q=` (`explorerUrl` in `src/lib/record.ts`). A late response of an older `open()` is ignored (`LoadSequence`).

The Explorer loads a record with `src/lib/record-load.ts`. The record and the timeline load independently, so a slow timeline does not delay the record. The record, the timeline and the citation each retry a 503 after 1, 3 and 8 seconds, because the D1 limit of the API uses a 10 second window. The API sends `Retry-After`, but CORS does not expose it. A spinner shows during the load and the retries. After a change of the citation style, the old citation stays visible but dimmed until the new one arrives. A failure shows a message and a "Try again" button (no button for a 404). "No relation events" shows only after a successful empty answer.

The Explorer relation graph (`RelationGraph.vue`) uses `src/lib/graph.ts`: `fetchRelationGraph` reads `/v3/documents/{key}/graph`, and `isGraphEmpty` is true only when nodes, externals and edges are all empty. Unresolved targets (`external`) show as dashed nodes that you cannot click. `LoadSequence` ignores a response when a newer load started. The API sends a relation and its inverse (`updates` / `updatedBy`); `mergeEdges` draws one line for each node pair, with the label from the root side. The SVG `viewBox` comes from `graphViewBox` over the estimated label boxes, so long docids do not touch the border. The SVG shows at its natural size (`graphDisplaySize`: 1 viewBox unit = 1 CSS px, capped at the container width). It does not shrink below 75 %; a narrower screen scrolls the graph horizontally. The 503 and failure messages are the same as in the search.

## AI access policy

`public/robots.txt` holds the AI policy: `Content-Signal: search=yes, ai-input=yes, ai-train=no, use=reference`, plus `Disallow: /` for the crawler list taken from the former Cloudflare managed robots.txt. The Cloudflare managed robots.txt must stay off for the zone, or it adds its own block on top. AI Crawl Control in the dashboard enforces the same policy at the edge (retrieval agents allowed, training crawlers blocked). `test/robots.test.ts` checks the file.

## CI/CD

Two GitHub Actions workflows (there is no GitHub Pages deploy, #124):
- **deploy_workers.yml** — `npm ci && npm test && npm run build`, then `wrangler deploy` (assets + `worker/`) on push to `main` and on `repository_dispatch`
- **links.yml** — the pull request check: `npm ci && npm test && npm run build`, serves `astro preview`, runs lychee link checker on `dist/**/*.html`

## Adding a new Relaton flavor

1. Add an entry to `src/data/flavors.ts` (with `id`, `label`, `fullName`, `category`, `gem`, `sources`, `repoUrl`)
2. Add a corresponding entry to `src/data/software.ts` (with `id`, `name`, `displayName`, `repoUrl`, `description`, `category`, `flavorId`)
3. Create a citation guide in root `flavors/content/<id>.md` (if `citationGuide: true`)
4. Sidebar links live in `src/layouts/Docs.astro` (`SIDEBARS`) if needed
