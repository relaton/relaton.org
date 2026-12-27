---
layout: ../../layouts/BlogPost.astro
title: "Support for IEEE IDAMS bibliographic data through the ieee-idams gem"
date: 2023-01-10
authors:
  - "Ronald Tse"
description: "Relaton now supports parsing IEEE IDAMS Exchange Format bibliographic data through the new ieee-idams Ruby gem."
---


## Introduction

The [Institute of Electrical and Electronics Engineers (IEEE)](https://www.ieee.org)
is the world's largest technical professional organization, producing over 200
standards and thousands of journal articles and conference papers each year.

IEEE publishes its bibliographic metadata in the **IEEE IDAMS Exchange Format**,
an XML-based format defined by a Document Type Definition (DTD) maintained by
IEEE Publishing Technology. This format is the authoritative source of
bibliographic data for all IEEE standards, journals, conferences, and books.

Relaton now supports this format through the
[**ieee-idams**](https://github.com/relaton/ieee-idams) gem, a Ruby library
that parses IEEE IDAMS Exchange data and maps it to the Relaton bibliographic
model.

## The IEEE IDAMS Exchange Format

The IDAMS Exchange Format is an XML schema that covers the full range of IEEE
publications, including:

- **Standards** — IEEE standards and amendments, with information on status,
  modification, sponsorship, and ICS codes.
- **Journal articles** — articles in IEEE journals, with volume, issue, and
  page number information.
- **Conference papers** — papers presented at IEEE conferences, including
  conference metadata.
- **Books** — IEEE-published books, including chapter-level metadata.
- **Multimedia** — audiovisual content published by IEEE.

The format has been refined over many years, with the current version
(Version 4.1, December 2022) incorporating significant enhancements. The gem
is developed against IEEE Publishing Technology's *Books Metadata Description
and XML Documentation* for that version, which is the document that defines
the element names, their nesting and their attributes; the DTD is the
machine-readable form of the same thing.

## DTD enhancements in December 2022

In November 2022, Shirley Wisk of IEEE Publishing Technology announced a
new version of the IDAMS DTD, to be released in mid December 2022. The
enhancements included:

### Article model enhancements

1. **Updated Article Suppression element** — added an `Expression of Concern`
   attribute, allowing IEEE to formally mark articles that have been the subject
   of concerns.

2. **Article Sharing and Policy elements** — new elements for managing article
   sharing and associated policies, enabling support for open access mandates
   and repository deposit requirements.

3. **Article Supplement Badge attributes** — new attributes for badges including
   *Dataset-Replicated*, *Dataset-Reproducible*, *Code-Reproducible*, and
   *Code-Replicated*, reflecting the growing importance of reproducible research.

4. **Associated Article attributes** — new attributes for *Provenance-Paper*
   and *Multi-Part* relationships, along with a comment element, improving
   the tracking of article provenance and multi-part works.

### Book model enhancements

5. **Book Free-to-Read elements** — new elements and attributes for managing
   free-to-read access periods for books, with attributes for specific use
   type, start and end dates, and promotion type.

6. **Chapter Free-to-Read elements** — corresponding elements for chapters
   within books, enabling granular access control at the chapter level.

## The ieee-idams gem

The `ieee-idams` gem implements a comprehensive object model that maps every
element of the IDAMS XML format to Ruby objects. The library covers all
elements of the exchange format:

**Publication-level:**
- `Publication`, `PublicationInfo`, `PubModel`
- `PublicationAcronym`, `StandardBundle`, `StandardPackageSet`
- `PubSponsor`, `PubSponsoringCommitteeSet`, `PubTopicalBrowseSet`

**Article-level:**
- `Article`, `ArticleInfo`, `ArticleAbstract`
- `ArticleCopyright`, `ArticleDate`, `ArticleFilename`, `ArticlePageNums`

**Book/Volume-level:**
- `Volume`, `VolumeInfo`, `VolumeInfoIssue`, `VolumeNoteGroup`

**Contributor and identification:**
- `Author`, `AuthorGroup`, `Affiliation`, `AffiliationGroup`,
  `AffiliationAddress`, `Address`
- `Publisher`, `Copyright`, `CopyrightGroup`
- `Isbn`, `ProductNumber`

**Subject and content:**
- `IcsCodes`, `IcsCodeTerm`, `Keyword`, `KeywordSet`
- `ConfGroup`, `Multimedia`, `MultimediaComponent`, `MultimediaCompressed`

**Standards structure:**
- `StandardBundle`, `StandardPackageSet`, `PackageMemberSet`
- `StandardModifierSet`, `StandardRelationship`

### How the model is declared

The gem does not parse XML by hand. Every class is a `Lutaml::Model::Serializable`
whose attributes are declared once, with the element names bound in an `xml`
mapping block beside them:

```ruby
class Publication < Lutaml::Model::Serializable
  model PubModel

  attribute :title, :string
  attribute :normtitle, :string
  attribute :standardsfamilytitle, :string
  attribute :publicationinfo, PublicationInfo
  attribute :volume, Volume

  xml do
    element "publication"
    map_element "title", to: :title, cdata: true
    map_element "normtitle", to: :normtitle, cdata: true
    map_element "standardsfamilytitle", to: :standardsfamilytitle
    map_element "publicationinfo", to: :publicationinfo
    map_element "volume", to: :volume
  end
end
```

One declaration therefore serves both directions: reading an element into a
typed attribute, and writing the attribute back out. Covering an element the
DTD gains is a matter of adding an attribute and its mapping, rather than
writing another branch in a parser.

### Usage

The gem can be used directly in Ruby code:

```ruby
require 'ieee-idams'

# Parse a single publication record
record = Ieee::Idams::Publication.from_xml(
  File.read("publication.xml")
)
```

The parsed object can then be used within the Relaton ecosystem to generate
bibliographic records in any supported format.

## From IDAMS to a Relaton record

The gem is the parsing layer; [relaton-ieee](https://github.com/relaton/relaton-ieee)
is the flavor that turns a parsed record into a Relaton `BibliographicItem`,
and it depends on `ieee-idams` for exactly that job. Its IDAMS parser takes a
`Publication` document and fills eighteen attributes on a
`RelatonIeee::IeeeBibliographicItem` — the document number, title, dates,
identifiers, contributors, abstract, copyright, document status, relations,
links, keywords, ICS codes, editorial group, the standard status and
modification flags, publication and hold status, and the document type — with
every record typed as a standard in English, Latin script.

Two parts of that mapping are worth knowing about, because they are where a
naive conversion would lose information.

The **document number** is not copied from a single field. It is reconstructed
from the record's normalized title together with `publicationinfo`'s standard
number, so that the Relaton record's identifier is the IEEE designator a
citation needs rather than an internal number.

The **relationships** arrive as IDAMS relation codes and are translated into
Relaton's typed relations:

| IDAMS code | Relaton relation |
|---|---|
| `S` | `obsoletedBy` |
| `V` | `updates` — revises |
| `T` | `updates` — amends |
| `C` | `updates` — corrects |
| `O` | `adoptedFrom` |
| `P` | `complementOf` — supplement |

The remaining codes the format defines are deliberately left unmapped rather
than guessed at. That table is the reason a Relaton record for an IEEE
standard knows which standard it revises, which it amends and which it
replaced — the relations downstream tools use to answer "is this the current
edition?" without a second lookup.

The corpus side is equally mechanical: the fetcher walks the IEEE dataset
(`ieee-rawbib`, XML files and zipped bundles), skips the records IEEE marks as
deleted, parses each through the gem, and writes BibYAML or BibXML. There is
no hand-edited intermediate format.

## Why this matters

The ieee-idams gem provides Relaton users with access to the authoritative
bibliographic source for all IEEE publications. With this gem, you can:

1. **Look up IEEE standards** using their IEEE standard numbers.
2. **Generate accurate citations** for journal articles and conference papers.
3. **Access comprehensive metadata** including sponsorship, ICS codes, and
   publication history.

## Conclusion

The addition of IEEE IDAMS support through the `ieee-idams` gem brings the
IEEE corpus into the Relaton ecosystem, providing users with reliable,
standardized bibliographic data for all IEEE publications.

We encourage users to explore the gem, contribute to its development,
and provide feedback to help improve this resource for the community.

The gem is open source under the BSD 2-Clause license and is available on
[GitHub](https://github.com/relaton/ieee-idams).
