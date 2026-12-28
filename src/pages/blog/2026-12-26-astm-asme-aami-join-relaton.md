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
[relaton-fetch](https://github.com/relaton/relaton-fetch).

## Live in the index

Live counts from [api.relaton.org](https://api.relaton.org), as of 2026-12-27:

| Flavour | Documents |
|---|---|
| `astm` | 80,849 |
| `asme` | 1,095 |
| `aami` | 289 |

For example, a search returns the ASTM records directly from the index:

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

## The rest of the wave

The remaining new publishers — API, ASD-STAN, AIA, AMCA, ASHRAE and CSA — ship
in Relaton 3.1.69 the next day
([release](https://github.com/relaton/relaton/releases/tag/v3.1.69)).

## Install

```console
$ gem install relaton -v 3.1.68
```

See the [Relaton 3.1.68 release notes](https://github.com/relaton/relaton/releases/tag/v3.1.68)
and the [Relaton repository](https://github.com/relaton/relaton).
