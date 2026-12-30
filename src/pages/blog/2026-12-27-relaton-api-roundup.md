---
layout: ../../layouts/BlogPost.astro
title: "The Relaton API: citation exports, edition diffs, update feeds, availability and reseller routing"
date: 2026-12-27
authors:
  - "Ronald Tse"
description: "What's new in the Relaton API: BibTeX, RIS and CSL-JSON exports from any record, field-level edition diffs, Atom update feeds, availability metadata and BSI reseller routing."
---

## What's new in the Relaton API

The Relaton API at [api.relaton.org](https://api.relaton.org) serves the Relaton
Index over HTTP. This roundup covers what has recently landed: citation exports
on any document, field-level edition diffs, update feeds, availability and
access metadata, and reseller routing.

The API runs entirely on Cloudflare — Workers, D1 and R2 — and indexes the
`relaton-data` repositories directly. It is read-only and requires no
authentication: responses carry a strong `ETag` with immutable caching
semantics, so a repeated request with `If-None-Match` answers `304 Not
Modified`. The interface is described in two complementary ways: an OpenAPI 3.1
specification at [api.relaton.org/openapi.json](https://api.relaton.org/openapi.json),
and a GraphQL schema at [api.relaton.org/graphql](https://api.relaton.org/graphql)
that mirrors the [Relaton model](/model/) — a `BibliographicItem` with every
docid, title in every language, date, contributor, relation and classification.
Everything below is live on the v3 API today.

## Citation exports

`GET /v3/documents/{key}?format=`

`format` takes `json` (the default), `xml`, `yaml`, or a citation export —
`bibtex`, `ris`, or `csl-json`. An explicit format overrides the `Accept`
header.

Citation exports mean a record can leave the API in the shape a reference
manager expects, without a second library on the client. The three export
formats render the same stored record: `bibtex` for BibTeX, `ris` for RIS, and
`csl-json` for CSL-JSON. The `format` parameter is explicit by design — it
overrides the `Accept` header — so a script can ask for one export and get it.
The examples below are the IETF record for RFC 8216, the HTTP Live Streaming
RFC, exported as BibTeX first and then as RIS.

```console
$ curl -s "https://api.relaton.org/v3/documents/RFC%208216?format=bibtex"
```

```text
@misc{RFC8216,
  title = {HTTP Live Streaming},
  author = {May},
  editor = {Pantos},
  series = {RFC},
  publisher = {RFC Publisher},
  year = {2017},
  month = {aug},
  keywords = {HTML, streaming, media},
  url = {https://www.rfc-editor.org/info/rfc8216},
  month_numeric = {8}
}
```

The same record as RIS:

```console
$ curl -s "https://api.relaton.org/v3/documents/RFC%208216?format=ris"
```

```text
TY  - STD
AU  - Pantos
AU  - May
PB  - RFC Publisher
TI  - HTTP Live Streaming
ID  - RFC 8216
PY  - 2017
LA  - en
KW  - HTML
KW  - streaming
KW  - media
UR  - https://www.rfc-editor.org/info/rfc8216
ER  -
```

## Edition diffs

`GET /v3/documents/{key}/diff?against={otherKey}`

The diff endpoint compares two records field by field: `changes[]` carries the
`before` and `after` values for each changed field, along with the structural
`relation` between the two records.

Each change names its `field`, a human-readable `label`, and either `before`
and `after` values or, for multi-valued fields such as `docidentifier` and
`relation`, the `added` and `removed` entries. The response also carries a
`summary` list of the same changes in a compact `field: before → after` form
and a `count`. The example compares ISO 9001:2015 against ISO 9001:2008 and
shows the date, edition, abstract, identifier and relation changes between
them: five changed fields, with the structural relation that records the 2015
edition obsoleting the 2008 one.

```console
$ curl -s "https://api.relaton.org/v3/documents/ISO%209001:2015/diff?against=ISO%209001:2008"
```

```json
{
  "from": { "key": "ISO 9001:2015", "flavor": "iso", "docid": "ISO 9001:2015", "year": 2015 },
  "to": { "key": "ISO 9001:2008", "flavor": "iso", "docid": "ISO 9001:2008", "year": 2008 },
  "relation": { "outgoing": ["obsoletes"], "incoming": ["obsoletedBy"] },
  "changes": [
    { "field": "date.published", "label": "date (published)", "before": "2015-09-22", "after": "2008-11-13" },
    { "field": "edition", "label": "edition", "before": "5", "after": "4" },
    { "field": "abstract", "label": "abstract", "before": "ISO 9001:2015 specifies …", "after": "ISO 9001:2008 specifies …" },
    { "field": "docidentifier", "label": "docidentifier", "added": ["ISO: ISO 9001:2008", "iso-reference: ISO 9001:2008(E)"], "removed": ["ISO: ISO 9001:2015", "iso-reference: ISO 9001:2015(E)"] },
    { "field": "relation", "label": "relation", "added": ["obsoletedBy ISO 9001:2015", "obsoletes ISO 9001:2000", "updatedBy ISO 9001:2008/Cor 1:2009"], "removed": ["obsoletedBy ISO 9001:2026", "obsoletes ISO 9001:2008", "obsoletes ISO 9001:2008/Cor 1:2009", "updatedBy ISO 9001:2015/Amd 1:2024"] }
  ],
  "summary": ["abstract: …", "date (published): 2015-09-22 → 2008-11-13", "edition: 5 → 4", "…"],
  "count": 5
}
```

(Trimmed: the abstract values and the remaining `summary` entries are
shortened.)

## Update feeds

Atom feeds track dataset updates:

* `GET /v3/updates.atom` — one entry per flavour, e.g. `aami — 298 documents`;
* `GET /v3/flavors/{flavor}/updates.atom` — a single flavour's feed;
* `GET /v3/updates.atom?q=…` — a watch query.

The JSON sibling is `GET /v3/updates?since=…`.

The update feeds are the dataset's own changelog. `/v3/updates.atom` carries
one entry per flavor, `/v3/flavors/{flavor}/updates.atom` is a single flavor's
feed, and `/v3/updates.atom?q=…` is a watch query. Each entry's summary states
the document count, the dataset update date, the index timestamp and an index
id, so a consumer can tell which snapshot of a flavor it is looking at — the
`aami — 298 documents` entry shown below names its dataset update of
2026-12-27. The JSON form returns the same fields for a poller that would
rather read JSON than parse Atom.

```console
$ curl -s https://api.relaton.org/v3/updates.atom
```

```xml
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>https://api.relaton.org/v3/updates.atom</id>
  <title>Relaton API — dataset updates</title>
  ...
  <entry>
    <id>https://api.relaton.org/v3/flavors/aami/updates.atom</id>
    <title>aami — 298 documents</title>
    <updated>2026-12-27T00:00:00.000Z</updated>
    <link rel="alternate" href="https://api.relaton.org/v3/documents?flavor=aami"/>
    <summary>298 documents; dataset updated 2026-12-27; indexed 2026-12-28T09:31:30.594Z; index 56c61c47267e</summary>
  </entry>
</feed>
```

(Trimmed.)

## Availability and access metadata

Documents carry an `availability` value — `open`, `preview`, `commercial`, or
`unknown`. `open` covers the IETF family plus ETSI, 3GPP, W3C, EU and IANA;
`preview` covers ISO (OBP preview links); `commercial` covers the store-linked
flavours. Availability is never guessed.

Availability is a stated fact about the record, not an inference: `open`
covers the IETF family plus ETSI, 3GPP, W3C, EU and IANA; `preview` covers ISO,
through its OBP preview links; `commercial` covers the store-linked flavors;
and `unknown` is recorded where the source states neither. The `availability`
facet is on `GET /v3/documents/facets`, and `GET /v3/search` accepts an
`?availability=` filter. In the live counts below, `open` is the largest group
at 547,444 documents, `commercial` follows at 434,286, `unknown` at 177,682 and
`preview` at 80,429. Alongside availability, each record exposes `access[]`
entries with a `role` — `publisher` for the record's own URL, `reseller` for a
reseller's copy, or `preview` for a preview link — so a client can show where a
document can actually be read.

Live facet counts as of 2026-12-28:

```console
$ curl -s https://api.relaton.org/v3/documents/facets
```

```json
{
  "facets": {
    "availability": [
      { "value": "open", "n": 547444 },
      { "value": "commercial", "n": 434286 },
      { "value": "unknown", "n": 177682 },
      { "value": "preview", "n": 80429 }
    ]
  }
}
```

(Trimmed to the `availability` facet.)

Records also expose `access[]` entries with a `role`: `publisher` (the record's
own URL), `reseller`, or `preview` (a preview link). For example, `RFC 8216`
carries:

```json
"availability": "open",
"access": [
  {
    "role": "publisher",
    "url": "https://www.rfc-editor.org/info/rfc8216",
    "flavor": "ietf",
    "key": "RFC 8216"
  }
]
```

## Reseller routing

BSI resells other publishers' standards — ASTM, ISO, SAE, ASME, API, IEC, ANSI,
AAMI, CEN and more. The BSI index now routes 84,813 resold rows: `index-v2`
grew from 103,869 to 188,682 rows, and the API's `bsi` dataset from 136,767 to
188,694 documents.

`GET /v3/documents/{key}` carries a realizations list across flavors — for
example, `ASME B16.9-2018` has two realizations: `asme` and `bsi` — and
`GET /v3/documents/{key}/realizations` returns the same work across flavors:

A work is the document; a realization is one flavor's record of it. The
response names the `work`, its `primary_flavor`, a `count` and the
`realizations` list, where the primary record is flagged and each realization
carries its own `href`, `file` and `indexed_at`. For `ISO 9001:2015` the two
realizations are the ISO record and the BSI adoption of the same standard.

```console
$ curl -s "https://api.relaton.org/v3/documents/ISO%209001:2015/realizations"
```

```json
{
  "work": "ISO 9001:2015",
  "primary_flavor": "iso",
  "count": 2,
  "realizations": [
    { "flavor": "iso", "key": "ISO 9001:2015", "docid": "ISO 9001:2015", "primary": true, "href": "/v3/documents/ISO%209001%3A2015?flavor=iso" },
    { "flavor": "bsi", "key": "ISO 9001:2015", "docid": "ISO 9001:2015", "primary": false, "href": "/v3/documents/ISO%209001%3A2015?flavor=bsi" }
  ]
}
```

(Trimmed; each realization also carries its `file` and `indexed_at`.)

## Try it

The API is at [api.relaton.org](https://api.relaton.org); the endpoint reference
lives at [relaton.org/api/](/api/).

Every endpoint is unauthenticated and documented: the OpenAPI 3.1 specification
is at [api.relaton.org/openapi.json](https://api.relaton.org/openapi.json), the
interactive reference at [api.relaton.org/docs](https://api.relaton.org/docs),
and the GraphQL endpoint at [api.relaton.org/graphql](https://api.relaton.org/graphql)
accepts queries that traverse relations across flavors. The counts quoted in
this post were read from live responses on 2026-12-27 and 2026-12-28.

The API is provided as a public service for standards development: cache
results locally where you can — the immutable `Cache-Control` responses are
designed for it — and avoid bulk queries in tight loops. Errors are RFC 9457
`problem+json`: `404` for an unknown key, and `406` when XML is negotiated but
the document has no stored XML serialization.
