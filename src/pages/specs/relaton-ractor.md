---
layout: ../../layouts/Docs.astro
title: Concurrency and Ractors
description: Running Relaton in Ruby Ractors — the Context architecture, per-Ractor state, and the explicit seal/adopt channel.

external_links:
  - url: https://github.com/relaton/relaton/blob/main/docs/ractor.md
---

## Summary

Since relaton 3.1.60 the gem is Ractor-safe: `require "relaton"`, a
`Relaton::Db`, flavor registration, pubid parsing and bib item
(de)serialization all work inside non-main Ractors. Safety rests on one
architecture: every piece of state is in one of two tiers, and nothing
mutable ever crosses a Ractor boundary implicitly.

## The two tiers

**Global read-only (shared).** Load-time constants, deep-frozen and
shareable — every Ractor reads the same objects: the schema versions
(`Relaton.schema_versions`), the flavor list
(`Relaton::Db::Registry::SUPPORTED_GEMS`), the stdlib logger severity table,
and the renderer's i18n tables.

**Context (one per Ractor, never shared implicitly).** Everything mutable or
with identity — configuration (`Db`, `Logger`, `Index`, `Sdo`), the flavor
registry, index pools, the equivalence tables, per-file locks, the pubid
parse memo and the lazy singletons. `Relaton::Context.current` is the
calling Ractor's own object; threads inside one Ractor share it. A worker
builds its registry from the processor classes the main Ractor already
loaded (~1 ms for the 43 flavors), so starting a worker is cheap.

## Propagating configuration: `Context.seal` / `Context.adopt`

Main-Ractor configuration does not propagate to workers implicitly — a
`Db.configure { |c| c.use_api = false }` in main is invisible in a worker,
which starts from the environment defaults. The explicit, safe channel is:

```ruby
snapshot = Relaton::Context.seal          # shareable value snapshot
worker = Ractor.new(snapshot) do |sealed|
  Relaton::Context.adopt(sealed)          # this Ractor's own mutable copy
  item = Relaton::Db.new(nil, nil).fetch("ISO 19115-1:2014")
  item.to_yaml
end
```

`seal` publishes only the plain-value configuration slots (class + listed
attributes); the live objects never cross and are never frozen. The logger
pool (IO), the pools, locks and memos are never sealed. `adopt` rebuilds
each configuration as the worker's own, mutable copy.

## What belongs to which Ractor

- A `Relaton::Db`, a parsed pubid, a bib item and a processor belong to the
  Ractor that created them — hand values (strings, frozen hashes, seal
  snapshots) across.
- A cache directory (`~/.relaton`) shared by several Ractors is safe to
  share: index file writes take an advisory `flock` on a sibling `.lock`
  file.
- A runtime `Registry#register` in the main Ractor is not seen by workers:
  a processor class is shareable, so pass it to the worker and register it
  there, or add the flavor to `SUPPORTED_GEMS`.

## Requirements and CI

- **Ruby ≥ 3.3** — the gem's `required_ruby_version`.
- Ractor behaviour is exercised on Ruby 3.4 and 4.0; Ruby 4.1 runs as an
  experimental CI leg.
- On engines without `Ractor` (JRuby, TruffleRuby) the process has a single
  context and the gem behaves as it did before per-Ractor state existed.
- The full architecture notes live in
  [`docs/ractor.md`](https://github.com/relaton/relaton/blob/main/docs/ractor.md)
  in the gem repository; the Ractor suite is `spec/relaton/ractor_spec.rb`.
