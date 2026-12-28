---
layout: ../../layouts/BlogPost.astro
title: "Relaton on Ruby 4.1"
date: 2026-12-25
authors:
  - "Ronald Tse"
description: "Ruby 4.1.0 ships today. Relaton 3.1.67 is ready for it: a Ractor-safe core with shared read-only data and per-Ractor context, plus a native gem stack rebuilt for Ruby 4.1."
---

## Ruby 4.1 is here — and Relaton is ready on the same day

[Ruby 4.1.0](https://www.ruby-lang.org/en/news/2026/12/25/ruby-4-1-0-released/)
was released today. [Relaton 3.1.67](https://github.com/relaton/relaton/releases/tag/v3.1.67)
followed at 09:58Z the same day, and it carries the Ractor-safe core: the
groundwork that lets Relaton run inside non-main Ractor workers.

## The Ractor model

Metanorma compiles documents in non-main Ractor workers. Under that model,
state splits in two:

* **Global read-only data** is shared read-only across Ractors.
* **Context** — configuration, caches, locks — is per Ractor.

Relaton 3.1.67 makes that split explicit in the core:

* `Relaton.prepare!` and the tier-1 shareability sweep (#912–#914) land in
  [PR #922](https://github.com/relaton/relaton/pull/922);
* the remaining module-level state moves into per-Ractor `Relaton::Context`
  slots (#915–#919, #921) in
  [PR #924](https://github.com/relaton/relaton/pull/924);
* lookup tables such as `iso639` are shareable too
  ([PR #933](https://github.com/relaton/relaton/pull/933)), with
  `Shareable.deep_freeze` for read-only tables.

### Per-Ractor state with `Relaton::Context`

A slot is fetched from the current Ractor's context and built on demand:

```ruby
slot = Relaton::Context.current.fetch(:slot) { build }
```

`Relaton::Context` also provides `Context.seal` and `Context.adopt`.

### Read-only tables with `Shareable.deep_freeze`

`Shareable.deep_freeze` prepares read-only tables for sharing. Shareable lookup
tables such as the `iso639` language tables ship in
[PR #933](https://github.com/relaton/relaton/pull/933).

## The native stack, rebuilt for Ruby 4.1

The native gem stack was rebuilt for Ruby 4.1: `parsanol`, `lutaml`, `yeptris`,
`teptris`, `unibuf`, `expressir`, and `moxml`. Relaton 3.1.68's CI now requires
a Ruby 4.1 matrix leg ([PR #936](https://github.com/relaton/relaton/pull/936)).

## Install

```console
$ gem install relaton -v 3.1.67
```

Relaton is at [github.com/relaton/relaton](https://github.com/relaton/relaton).
