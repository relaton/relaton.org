## Scope

The **`relaton`** gem is the single Relaton Ruby gem: the library, its ~43
flavor plugins (ISO, IEC, IETF, NIST, IEEE, …), the `relaton` CLI and the
citation renderer. It obtains authoritative bibliographic entries for
technical standards and expresses them in the
[Relaton bibliographic model](https://github.com/relaton/relaton-models), an
expression of ISO 690. It is the underlying bibliographic tool for the
[Metanorma](https://github.com/metanorma/metanorma) toolset.

Requires **Ruby 3.3** or later.

## Caching and lookup

`Relaton::Db` caches entries it has retrieved, so subsequent iterations do
not need to go back online: a global cache (all entries retrieved by the
user) and, when given one, a local cache for the current document. The cache
is keyed by the parsed pubid.

On a cache miss the API tier (`api.relaton.org`, on by default) is asked
first, and the flavor answers what the API does not: its published data index
(`relaton-data-<flavor>`) or the live source. A stale cache entry is served
when the network fails; offline mode (`RELATON_OFFLINE=1`) answers from the
cache only.

## Formats

Items serialise to and from Relaton XML, Relaton YAML, JSON, RFC XML,
AsciiBib, BibTeX, RIS, EndNote and CSL-JSON, and render as ISO 690 references
and in-text citations (`to_iso690`, `to_iso690_citation`).

## Flavors

Every standards body is a flavor inside the one gem — see the
[flavor catalog](/flavors/). `Relaton::Db::Registry::SUPPORTED_GEMS` lists
them. The identifier prefix selects the flavor (`ISO 19115-1:2014`,
`IETF RFC 8446`, `NIST SP 800-188`, `doi:10.1145/3448147`, …); an
identifier nothing recognizes raises `Relaton::UnknownReferenceError`.

## Usage

```ruby
require "relaton"

# No cache; entries are fetched on demand
db = Relaton::Db.new(nil, nil)

# Global cache only (~/.relaton by default)
db = Relaton::Db.new("~/.relaton", nil)

# Both a global and a local cache
db = Relaton::Db.new("~/.relaton", "localcache")

item = db.fetch("ISO 19011", "2011")            # => Relaton::Bib::ItemData
item = db.fetch("ISO 19011", "2011", all_parts: true)
puts item.to_xml                                 # Relaton XML
puts item.to_yaml                                # Relaton YAML
puts item.to_bibtex

Relaton.parse_bibdata(File.read("bibdata.xml"))  # parse a bibdata/bibitem XML
```

Searches for an edition in a range use `publication_date_before:` /
`publication_date_after:`.
