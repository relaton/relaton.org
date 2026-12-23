---
layout: ../layouts/Docs.astro
title: Getting Started
description: Install Relaton and fetch your first bibliographic record in under two minutes.
---

# Getting Started

Relaton is a Ruby gem for fetching, storing, and rendering bibliographic data about standards documents. This guide walks you through installation and your first lookup.

## Prerequisites

- **Ruby 3.3+** — check with `ruby -v`
- **Bundler** (recommended) — `gem install bundler`

## Install

Install the gem — the library, all ~43 flavors, the `relaton` CLI and the citation renderer ship in it:

```bash
gem install relaton
```

Or add to your Gemfile:

```ruby
gem 'relaton'
```

## Your First Lookup

Fetch a bibliographic record by its publication identifier:

```ruby
require 'relaton'

db = Relaton::Db.new(nil, nil)       # no local cache; ~/.relaton global cache
bib = db.fetch "ISO 690:2021"
puts bib.to_xml
```

Relaton recognizes the `ISO 690:2021` identifier, routes the query to the ISO flavor, and returns a structured `Relaton::Bib::ItemData` with full metadata — title, dates, contributors, identifiers, relations, and more. A cache miss asks [api.relaton.org](/api/) first, then the flavor's published data index or live source.

## Fetch from Other Organizations

All ~43 flavors ship in the same gem. Use the same API:

```ruby
# IETF RFC
rfc = db.fetch "RFC 8446"

# ITU Recommendation
itu = db.fetch "ITU-T G.989.2"

# NIST Special Publication
nist = db.fetch "NIST SP 800-188"

# DOI lookup
doi = db.fetch "doi:10.1145/3448147"

# ISBN lookup
isbn = db.fetch "ISBN 978-0-12-064481-0"
```

Each lookup returns a `Relaton::Bib::ItemData` with the same data model, regardless of source organization. Options include `all_parts: true`, `publication_date_before:` / `publication_date_after:` and a publication `year`.

## Serialize to Different Formats

```ruby
bib = db.fetch "ISO 690:2021"

# YAML (default)
puts bib.to_hash.to_yaml

# Relaton XML
puts bib.to_xml

# BibTeX
puts bib.to_bibtex

# RIS / EndNote / CSL-JSON
puts bib.to_ris
puts bib.to_endnote
puts bib.to_csl_json

# AsciiBib
puts bib.to_asciibib
```

See [Serializations](/model/serializations) for format details.

## Use the CLI

The `relaton` executable ships in the gem:

```bash
# Fetch and output in different formats
relaton fetch "ISO 690:2021" --format yaml
relaton fetch "ISO 690:2021" --format xml
relaton fetch "ISO 690:2021" --format bibtex

# Search / resolve through the Relaton Index
relaton search "ISO 690"
relaton resolve "ISO 690:2021"

# Cite a record in a citation style
relaton cite "ISO 690:2021" --style iso-690 --lang en
```

The `relaton-cli` rubygems artifact is a frozen compatibility shell that depends on `relaton`.

## Render Citations

The ISO 690 renderer is in the gem:

```ruby
bib = db.fetch "ISO 690:2021"

# Reference-list entry
puts bib.to_iso690(lang: "en")

# In-text citation
puts bib.to_iso690_citation(lang: "en")
```

## Data Model

Every item follows the same structure, derived from [ISO 690](/model/iso-690/):

- **Titles** — in multiple scripts and languages
- **Contributors** — persons and organizations with typed roles
- **Dates** — published, accessed, created, and more
- **Identifiers** — document IDs, DOIs, ISBNs, URIs
- **Relations** — replaces, amends, updates, derives, and 60+ more
- **Extensions** — flavor-specific fields per SDO

See the [full model documentation](/model/) for details on every entity.

## Flavors

Every standards body is a flavor inside the one `relaton` gem — there are no per-flavor gems to install. See the [flavor catalog](/flavors/) for all of them, and the [software catalog](/software/) for the gem and its tools.

## What's Next

- [Model overview](/model/) — understand the bibliographic item structure
- [ISO 690 guidelines](/model/iso-690/) — the bibliographic standard behind Relaton
- [Flavor extensions](/model/flavor-models) — per-organization model fields
- [Serializations](/model/serializations) — YAML, XML, BibTeX, AsciiBib, JSON-LD
- [Concurrency and Ractors](/specs/relaton-ractor) — running Relaton in Ractors
