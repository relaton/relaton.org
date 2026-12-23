---
layout: ../../layouts/Docs.astro
title: Relaton on Ruby
description: The relaton gem — fetch, cache, parse and serialize bibliographic entries for technical standards.

feature_with_priority: 2

external_links:
  - url: https://github.com/relaton/relaton/tree/main/docs
---

## Scope

The **`relaton`** gem is a single Ruby gem that bundles the Relaton library,
its flavor plugins (ISO, IEC, IETF, NIST, IEEE and ~40 more standards
bodies), the `relaton` command-line tool and the citation renderer. It
obtains authoritative bibliographic entries for technical standards and
expresses them in the Relaton bibliographic model — an expression of
[ISO 690](/model/iso-690/).

Requires **Ruby 3.3** or later.

## Usage

```ruby
require "relaton"

db = Relaton::Db.new(nil, nil)       # nil local cache; ~/.relaton global cache
item = db.fetch("ISO 19115-1:2014")  # => Relaton::Bib::ItemData
puts item.to_xml
```

`db.fetch(reference, year = nil, opts = {})` takes a standards identifier
(`ISO 19115-1:2014`, `IETF RFC 8446`, `NIST SP 800-188`, `doi:10.1145/3448147`, …)
and routes it to the owning flavor. Useful options include:

- `all_parts: true` — the reference to all parts of a document
  (`ISO 19115 (all parts)`), the part retained as a `partOf` relation;
- `publication_date_before:` / `publication_date_after:` — select an edition
  within a date range.

`Relaton.parse_bibdata(xml)` parses a bibdata/bibitem XML string and returns
the matching item regardless of flavor.

## How a lookup resolves

1. **Cache** — `Relaton::Db` caches entries in lutaml-store backends under
   `~/.relaton` (a global cache, and a local cache when one is given), keyed
   by the parsed pubid.
2. **api.relaton.org** — on a cache miss the default lookup path asks
   `GET /v3/documents/<key>` (on by default; `RELATON_USE_API=0` or
   `Db.configuration.use_api = false` turns it off). A 404 is not a
   not-found and falls through to the flavor.
3. **The flavor** — the flavor answers from its published data index
   (`relaton-data-<flavor>`: a GitHub Pages machine index or an
   `index-vN.zip`) or, for flavors without a data index, from the live
   source (IETF, arXiv, DOI, ISBN, …).

A stale cache entry is served when the network fails. Offline mode
(`RELATON_OFFLINE=1` or `Db.configuration.offline = true`) answers from the
cache only and raises on a miss.

## Configuration

```ruby
Relaton::Db.configure do |c|
  c.use_api  = false               # skip api.relaton.org
  c.api_host = "https://api.relaton.org"
  c.offline  = true                # cache-only
end
```

## Formats

A fetched item serialises to Relaton XML (`to_xml`), Relaton YAML
(`to_yaml` / `to_hash`), JSON (`to_json`), RFC XML (`to_rfcxml`), AsciiBib
(`to_asciibib`), BibTeX (`to_bibtex`), RIS (`to_ris`), EndNote (`to_endnote`),
CSL-JSON (`to_csl_json`), and ISO 690 reference / in-text citation
(`to_iso690`, `to_iso690_citation`).

## CLI

The `relaton` executable ships in the gem (`gem install relaton`): `relaton
fetch`, `convert`, `search`, `resolve`, `document`, `cite`, `validate`,
`index`, and the `collection` / `db` subcommands. The `relaton-cli` rubygems
artifact is a frozen compatibility shell that depends on `relaton`.

## Flavors

All flavors ship inside the one gem — there are no separate per-flavor gems
to install. `Relaton::Db::Registry::SUPPORTED_GEMS` lists them; see
[Flavors](/flavors/) for the full catalog.

## Concurrency

The gem is Ractor-safe: see [Concurrency and Ractors](/specs/relaton-ractor)
for the per-Ractor Context architecture and the explicit `Context.seal` /
`Context.adopt` configuration channel.
