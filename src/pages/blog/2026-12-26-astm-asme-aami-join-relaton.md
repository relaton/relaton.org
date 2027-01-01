---
layout: ../../layouts/BlogPost.astro
title: "ASTM, ASME and AAMI join Relaton"
date: 2026-12-26
authors:
  - "Ronald Tse"
description: "Relaton 3.1.68 adds the ASTM, ASME and AAMI flavours with their pubid grammars and datasets, and reads title content as ordered mixed content."
---

## Three more standards publishers in the combined gem

Relaton 3.1.68 — released 2026-12-26, 10:20Z — adds three standards publishers
to the combined `relaton` gem, the first three of ten new publisher flavours
landing in Relaton 3.1.68 and 3.1.69:

| Publisher | Class | Source | Dataset |
|---|---|---|---|
| ASTM | `Relaton::Astm` | Crossref `10.1520` dataset | [relaton-data-astm](https://github.com/relaton/relaton-data-astm) |
| ASME | `Relaton::Asme` | the public products catalogue | [relaton-data-asme](https://github.com/relaton/relaton-data-asme) |
| AAMI | `Relaton::Aami` | Crossref `10.2345` deposits | [relaton-data-aami](https://github.com/relaton/relaton-data-aami) |

Each flavour ships with its `pubid` grammar and its own `relaton-data-*`
dataset repo ([#953](https://github.com/relaton/relaton/pull/953),
[#955](https://github.com/relaton/relaton/pull/955),
[#957](https://github.com/relaton/relaton/pull/957)). The GraphQL/HTTP fetchers
for the new flavours live in the new producer gem,
[relaton-fetch](https://github.com/relaton/relaton-fetch). If you cite ASTM,
ASME or AAMI documents, `Relaton::Db` now resolves them the same way it
resolves every other flavor.

## What a flavor is

Every standards body Relaton fetches is a flavor bundled in the combined gem: a `Relaton::<Flavor>` module whose processor registers a prefix and default prefixes with the registry, so `Relaton::Db` can route a reference you give it to the right body by its identifier. Each flavor ships its own `pubid` grammar — the structured identifier parser that turns a printed designation into its parts and back — and its own `relaton-data-*` dataset repository, the record corpus the gem reads when it fetches a document. Flavor code loads on demand via `autoload`; a flavor the process never names is never loaded.

Two kinds of source feed the new flavors. ASTM and AAMI deposit their standards with Crossref as DOI-registered works, while ASME publishes its catalogue as a public JSON API. The producer side lives in a separate gem, [relaton-fetch](https://github.com/relaton/relaton-fetch): the crawlers, adapters and index builders that populate the `relaton-data-*` repositories. The dependency is one-way — `relaton-fetch` depends on `relaton` and `pubid`, and `relaton` never depends on it — and its pipeline is shared across flavors: prepare, enumerate, fetch in a worker pool, validate, store write, prune, then the index build. One bad record never stops a crawl; it is counted, listed and warned about.

## How each new flavor reads its catalogue

**ASTM** (`Relaton::Astm`) owns the `ASTM` prefix and the Crossref prefix `10.1520` dataset. ASTM deposits every standard with a DOI at Crossref under that prefix — 110,620 works of type `standard` at the 2026-12-26 count — and the designation is the DOI: `10.1520/f0136-11` is `ASTM F0136-11`. The deposit carries no designation in its title and no publication date, so the adapter walks `api.crossref.org/prefixes/10.1520/works` with the deep-paging cursor at one request a second and maps each work through `Relaton::Astm::Parser`: the designation becomes the primary docidentifier, the DOI and ISBN stay beside it, and `ext` gets the document class ASTM states at the head of the title (`guide`, `technical-report`, or `standard`). The flavor is one of the five BSI-resold publishers the gem carries as native flavors (relaton/relaton#951): BSI's storefront resells about 38k ASTM designations, and those rows belong to this flavor's dataset rather than to a BSI one.

**ASME** (`Relaton::Asme`) owns the `ASME` prefix and its own catalogue dataset. ASME publishes its catalogue as a public JSON API — `https://www.asme.org/api/products?productLine=Books&page=N` — 1,286 products in 52 pages of 25 at the 2026-12-26 count, of which 678 are codes and standards; the other 608 are ASME Press books, which a record filter drops. The catalogue is the dataset because ASME's Crossref prefix `10.1115` holds 274k works of which 17 are of type `standard`. Every edition is its own document — 678 products expand to 1,162 records — and each names its neighbors: the 2020 edition of `B73.1` carries `hasSuccessor` → `ASME B73.1-2026`, and the newest carries `successorOf` → the one before it. The flavor is one of the five BSI-resold publishers too; BSI resells about 1.5k ASME designations.

**AAMI** (`Relaton::Aami`) owns the `AAMI` prefix and the Crossref prefix `10.2345` dataset. AAMI deposits its publications with Crossref under that prefix typed `book`: 358 deposits at the 2026-12-26 count, of which 303 carry a designation in front of their own title and are this dataset's documents; the other 55 are the guides and monographs AAMI sells beside its standards, which carry no designation and are skipped, not failed. The store is a Salesforce Experience Cloud application whose sitemap names no product, so the deposit is the catalogue, and a deposit's title is the only place the designation is stated — for example `AAMI TIR97:2019; Principles for medical device security…` or a joint `ANSI/AAMI/ISO 14117:2019`. The designation is the primary docidentifier verbatim as AAMI prints it, co-publishers and all, with the ISBN and DOI beside it; a joint form is one identifier, so the co-publication sits in the record's identity. The flavor is the fifth BSI-resold publisher.

In each case a designation the published grammar cannot read is data, not a failure: the record is written and dated correctly, its row is left out of the index, and the document is never lost — it becomes reachable once the grammar reads the shape.

## Live in the index

Each flavor's dataset is crawled into a `relaton-data-*` repository and indexed into the API's per-flavor dataset. Live counts from [api.relaton.org](https://api.relaton.org), as of 2026-12-27:

| Flavour | Documents |
|---|---|
| `astm` | 80,849 |
| `asme` | 1,095 |
| `aami` | 289 |

For example, you can search the index for ASTM records directly:

```console
$ curl -s "https://api.relaton.org/v3/search?q=ASTM&limit=1"
```

```json
{
  "q": "ASTM",
  "items": [
    {
      "key": "ASTM D1500",
      "flavor": "astm",
      "docid": "ASTM D1500",
      "title": "Test Method for ASTM Color of Petroleum Products (ASTM Color Scale)",
      "year": 2008,
      "availability": "commercial"
    }
  ]
}
```

(Response trimmed to `items[0]`.)

## Mixed-content titles in `Relaton::Bib::Title`

Also in 3.1.68: `Relaton::Bib::Title` content is now read as ordered mixed
content, preserving inline `<stem>` (MathML, AsciiMath, LaTeX) and typed
inline elements in titles
([#956](https://github.com/relaton/relaton/pull/956),
issue [#954](https://github.com/relaton/relaton/issues/954)).

A standards title is not always plain text. It can carry inline math — a `<stem>` element in MathML, AsciiMath or LaTeX — and typed inline elements inside a sentence: emphasis, strong, subscript, superscript, teletype, underline, strike, smallcap, a line break or paragraph, and cross-references (`eref`, `xref`, `fn`, `link`). `Title#content` stays the sanitized markup string, so the XML and YAML forms are unchanged; `InlineContent` reads it back as the schema declares it — `BasicElement[0..*]` — exposing the text runs and typed inline elements in document order. That preserves where a formula or a citation sits inside the title, so a title survives a parse-and-serialize round trip and two titles compare structurally rather than as flattened strings.

## The rest of the wave

The remaining new publishers — API, ASD-STAN, AIA, AMCA, ASHRAE and CSA — ship
in Relaton 3.1.69 the next day
([release](https://github.com/relaton/relaton/releases/tag/v3.1.69)).

## Limitations

Each flavor only reaches the data its source publishes. ASTM's Crossref
deposits carry no designation in the title and no publication date, so
the adapter reads the designation from the DOI and the document class
from the head of the title. ASME's catalogue mixes standards with 608
ASME Press books, which the record filter drops; AAMI's 358 deposits
include 55 guides and monographs with no designation, which are skipped
rather than failed. A designation the published grammar cannot read is
written and dated but stays out of the index until the grammar reads the
shape.

## Install

Install the release with:

```console
$ gem install relaton -v 3.1.68
```

See the [Relaton 3.1.68 release notes](https://github.com/relaton/relaton/releases/tag/v3.1.68)
and the [Relaton repository](https://github.com/relaton/relaton). If you find an
ASTM, ASME or AAMI designation that does not parse,
[file an issue](https://github.com/relaton/relaton/issues).
