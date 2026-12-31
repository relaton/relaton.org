---
layout: ../../layouts/BlogPost.astro
title: "Relaton in 2027: the 2026 record and the programme for the year"
date: 2027-01-01
authors:
  - "Ronald Tse"
description: "The Relaton team wishes the community a happy New Year. In 2026 Relaton shipped the Ruby 4.1 Ractor-safe core, added the ASTM, ASME and AAMI publisher flavors and the rest of the December wave, and opened the Relaton Index as a public API and an MCP server. This post records what shipped, the 2027 programme from the repos, and the boundaries that remain."
---

As 2026 closes and 2027 begins, the Relaton team thanks everyone who used
the data model, the gems, the datasets, the API and the MCP server during
the year — everyone who reported an identifier that would not parse,
contributed a grammar rule or a data fix, tested a release on release day,
and filed the issues that turned into the work below — and wishes the
community a happy New Year. In 2026 Relaton completed the 3.1 line, made
the core Ractor-safe ahead of Ruby 4.1 on the day the interpreter
shipped, added a wave of new standards-publisher flavors with their pubid
grammars and datasets, and turned the Relaton Index into a public
service: a read-only HTTP and GraphQL API with citation exports, edition
diffs, update feeds, availability metadata and reseller routing, plus a
Model Context Protocol server over the same index. At the start of 2027
the index at [api.relaton.org](https://api.relaton.org) reports 48
flavors and 1,420,062 documents.

## 2026 in review

### Relaton on Ruby 4.1

[Ruby 4.1.0](https://www.ruby-lang.org/en/news/2026/12/25/ruby-4-1-0-released/)
was released on 2026-12-25, and
[Relaton 3.1.67](https://github.com/relaton/relaton/releases/tag/v3.1.67)
followed at 09:58Z the same day. The release carries the Ractor-safe
core, recorded in the post [Relaton on Ruby 4.1](/blog/2026-12-25-relaton-ruby-4-1/):
the state a Ractor shares is read-only and deep-frozen, and everything
mutable lives in a per-Ractor `Relaton::Context`.

The audit behind the change found 131 unshareable constants under
`Relaton`, and the tier-1 sweep deep-freezes them at load; a spec walks
every constant under `Relaton` after loading `lib/relaton/**` and fails
on anything unshareable outside its two-entry allowlist. `Relaton.prepare!`
loads per flavor what a worker's runtime path needs before workers are
spawned, `Relaton::Context.seal` and `Context.adopt` pass configuration
across the boundary, and `Shareable.deep_freeze` is the single helper
that freezes a value and everything it reaches. On the native side, the
gem stack — `parsanol`, `lutaml`, `yeptris`, `teptris`, `unibuf`,
`expressir` and `moxml` — was rebuilt for Ruby 4.1, and Relaton 3.1.68
added a Ruby 4.1 matrix leg to CI so the combination is exercised on
every change rather than only at release time.

The Ractor model states its own limit in complete sentences: a non-main
Ractor must never load gem code, so a worker calls `Relaton.prepare!`
once in the main Ractor before spawning, and indexes are still reloaded
per Ractor because context is per-Ractor by design.

### ASTM, ASME and AAMI join Relaton — and the December flavor wave

[Relaton 3.1.68](https://github.com/relaton/relaton/releases/tag/v3.1.68)
was released on 2026-12-26 at 10:20Z and added three standards
publishers to the combined gem, each with its own `pubid` grammar and
its own `relaton-data-*` dataset repo:

| Publisher | Class | Source | Dataset |
|---|---|---|---|
| ASTM | `Relaton::Astm` | Crossref `10.1520` dataset | [relaton-data-astm](https://github.com/relaton/relaton-data-astm) |
| ASME | `Relaton::Asme` | the public products catalogue | [relaton-data-asme](https://github.com/relaton/relaton-data-asme) |
| AAMI | `Relaton::Aami` | Crossref `10.2345` deposits | [relaton-data-aami](https://github.com/relaton/relaton-data-aami) |

The post [ASTM, ASME and AAMI join Relaton](/blog/2026-12-26-astm-asme-aami-join-relaton/)
records the source counts: ASTM deposits 110,620 works of type
`standard` under its Crossref prefix, ASME's public catalogue held 1,286
products of which 678 are codes and standards, and AAMI held 358
Crossref deposits of which 303 carry a designation. Each designation the
grammar cannot read is kept as data rather than treated as a failure:
the record is written and dated correctly, its row is left out of the
index, and it becomes reachable once the grammar reads the shape.

[Relaton 3.1.69](https://github.com/relaton/relaton/releases/tag/v3.1.69)
followed on 2026-12-27 with the API, ASD-STAN, AIA, AMCA, ASHRAE and CSA
flavors. The producer side for the new flavors lives in the separate gem
[relaton-fetch](https://github.com/relaton/relaton-fetch): the crawlers,
adapters and index builders that populate the `relaton-data-*`
repositories. The dependency is one-way — `relaton-fetch` depends on
`relaton` and `pubid`, and `relaton` never depends on it. Across the
year the gem also added the SAE, arXiv, EU, WMO, EVS, ANSI, BSH, NISO
and NEMA flavors. Also in 3.1.68, `Relaton::Bib::Title` content is read
as ordered mixed content, preserving inline `<stem>` and typed inline
elements in titles through a parse-and-serialize round trip.

### The Relaton API

The [Relaton API roundup](/blog/2026-12-27-relaton-api-roundup/) records
what landed at [api.relaton.org](https://api.relaton.org) during the
year. The API serves the Relaton Index over HTTP from Cloudflare
Workers, D1 and R2; it is read-only, requires no authentication, and
carries strong `ETag`s with immutable caching, an OpenAPI 3.1 document
at `/openapi.json` and a model-typed GraphQL endpoint at `/graphql`.

- **Citation exports.** `GET /v3/documents/{key}?format=bibtex|ris|csl-json`
  renders the stored record in the shape a reference manager expects.
- **Edition diffs.** `GET /v3/documents/{key}/diff?against={otherKey}`
  compares two records field by field, with `before`/`after` values for
  single-valued fields, `added`/`removed` entries for multi-valued ones,
  and the structural relation between the two records.
- **Update feeds.** `GET /v3/updates.atom`, `/v3/flavors/{flavor}/updates.atom`
  and `?q=…` watch queries report each dataset's document count, update
  date, index timestamp and index id; `GET /v3/updates?since=…` is the
  JSON sibling.
- **Availability and access metadata.** Document records carry an
  `availability` value — `open`, `preview`, `commercial` or `unknown` —
  and `access[]` entries with a `role` of `publisher`, `reseller` or
  `preview`. Availability is recorded from the source and never guessed.
- **Reseller routing.** The BSI index routes 84,813 resold rows: `index-v2`
  grew from 103,869 to 188,682 rows, and the API's `bsi` dataset from
  136,767 to 188,694 documents. `GET /v3/documents/{key}/realizations`
  returns the same work across flavors, flagging the primary record.

The year also brought batch resolution (`POST /v3/documents/batch`), a
shared read-through cache that answers DOI and ISBN keys absent from the
curated datasets and reports its provenance in `X-Relaton-Cache` headers,
and warm edge reads that answer repeated `GET /v3/documents/{key}`
requests with `X-Relaton-Cache: hit` without querying the dataset. Live
facet counts read from `/v3/documents/facets` on 2027-01-01: `open`
547,574, `commercial` 515,077, `unknown` 178,045 and `preview` 80,429.

### The Relaton MCP server

On 2026-12-28 the Relaton Index became available over the Model Context
Protocol, recorded in [Introducing the Relaton MCP server](/blog/2026-12-28-relaton-mcp-server/).
There are two ways to connect, both exposing the same nine tools: a
hosted endpoint at `https://mcp.relaton.org/mcp` over Streamable HTTP,
and the npm package `@relaton/mcp` (v0.1.1, published with provenance)
over stdio. The server lives in
[relaton/relaton-mcp](https://github.com/relaton/relaton-mcp) and is
listed in the official MCP registry as `org.relaton/mcp`.

Every tool is a thin wrapper over one v3 endpoint: `search`, `resolve`,
`cite`, `get_document`, `graph`, `realizations`, `timeline`,
`citation_chain` and `updates`. The server is a stateless transport
over the API — no session, no database of its own, no cached copy of
the index — so a tool call is a request to `api.relaton.org` and the
answer is the API's own answer. The hosted endpoint is public and
read-only, with no account, no API key and no telemetry; OAuth 2.1
(RFC 9728) support exists as groundwork and defaults to off.

## The 2027 programme

The 2027 work is recorded in the repositories' roadmap files, and each
item below names its source. No dates are promised beyond the roadmap's
own status notes.

**Relaton core roadmap.** The open items recorded in the
`relaton/relaton` roadmap are the hard grammar edges in the identifier
layer. For the NIST bare-number family, the
fused word-suffix forms (`NCNnR`, `PERMInS`, `BFRnL`) fail
`render(parse(x)) == x`, and 194 rows fail Law 1b on the nA token's
structural placement; both are tracked in
`spec/corpus/known_failures/nist-*.txt`. The CRPL `indx` edge
(pubid#557) no longer appears in current corpus rows. The shared
identifier workstream is `pubid` 2.0.0 final, on which isodoc#842
waits.

**Relaton API plan (`TODO.api` in relaton-api-js).** The open phases are:

- the IETF unified dataset (`01-ietf-unified-dataset.md`) — the dataset
  is built as index-v2; the API-side import switch remains;
- storage v2 (`02-storage-v2.md`) — the schema and the ingest-v2/reconcile-v2
  producer have shipped; the full re-ingest run per flavor, the v3
  routes over the loader and the v1 cutover remain;
- the index contract (`06-index-contract-all-flavors.md`) — the query
  side (`lookup.ts` canonicalization) remains, and the derived-canonical
  pass retires once every flavor's index regenerates with alias rows;
- the `@relaton/api` npm package (`07-npm-package.md`) — the library,
  CLI and contract fixtures are built; the owner registers the npm
  Trusted Publisher and the dogfood instance follows;
- the repo decomposition (`08-repo-decomposition.md`) — `/search` and
  `/collections` still read the v1 documents table, and the dogfood
  instance remains;
- the code-quality refactor (`13-code-quality-refactor.md`) — the typed
  home renderer, a typed `IngestChunk` model for admin ingest and the
  split of `tools/build_ingest.rb` when the gem extracts.

## Boundaries and what remains outside the current work

The counts in this post are live readings from `api.relaton.org` taken
on 2027-01-01, and they move as datasets are crawled and indexed. A
standards body is present in the index only where a maintained dataset
exists: there are 48 index flavors today, and the flavors on
relaton.org's catalog pages are the ones documented for citation. The
availability facet reports what the source states; where a source
states neither an open, preview nor commercial status, the value is
`unknown` rather than an inference.

The MCP server adds no state and no semantics of its own: it is a
stateless transport over the API, the hosted endpoint is read-only and
unauthenticated, and the OAuth 2.1 support defaults to off until write
scopes exist. On Ruby, a non-main Ractor must not load gem code — a
worker prepares flavors in the main Ractor with `Relaton.prepare!` —
and indexes reload per Ractor by design. The gem's native stack is
built against the Ruby ABI, so each Ruby major release needs the stack
rebuilt before CI can exercise the new interpreter. The identifier
grammars still carry known failures in the corpus for the NIST nA family
and the CRPL `indx` edge; those failures are tracked by name in the
corpus manifests rather than ignored.

## Thank you, and where to start

Relaton is a community project, and the 2026 work reflects the contributions
of many people across the gem, the datasets, the API and the servers. To
everyone who opened an issue, contributed a grammar rule or a record,
reproduced a failure and tested a fix: thank you. The team wishes the
community a happy New Year and a productive 2027.

- The site and model documentation: [relaton.org](https://www.relaton.org), the [model](/model/), and the [flavors](/flavors/)
- The API: [api.relaton.org](https://api.relaton.org), the [API documentation](/api/) and the [OpenAPI 3.1 document](https://api.relaton.org/openapi.json)
- The MCP server: `https://mcp.relaton.org/mcp` and [relaton/relaton-mcp](https://github.com/relaton/relaton-mcp)
- The gem: [relaton/relaton](https://github.com/relaton/relaton) and the [3.1.74 release](https://github.com/relaton/relaton/releases/tag/v3.1.74)
- The producer: [relaton/relaton-fetch](https://github.com/relaton/relaton-fetch)
- The 2026 posts: [Ruby 4.1](/blog/2026-12-25-relaton-ruby-4-1/), [ASTM, ASME and AAMI](/blog/2026-12-26-astm-asme-aami-join-relaton/), [the API roundup](/blog/2026-12-27-relaton-api-roundup/) and [the MCP server](/blog/2026-12-28-relaton-mcp-server/)
