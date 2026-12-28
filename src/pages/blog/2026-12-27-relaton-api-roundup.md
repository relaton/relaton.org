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

## Citation exports

`GET /v3/documents/{key}?format=`

`format` takes `json` (the default), `xml`, `yaml`, or a citation export —
`bibtex`, `ris`, or `csl-json`. An explicit format overrides the `Accept`
header.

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

The `availability` facet is on `GET /v3/documents/facets`, and
`GET /v3/search` accepts an `?availability=` filter. Live facet counts as of
2026-12-28:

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

`GET /v3/documents/{key}` carries a realizations list across flavours — for
example, `ASME B16.9-2018` has two realizations: `asme` and `bsi` — and
`GET /v3/documents/{key}/realizations` returns the same work across flavours:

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
