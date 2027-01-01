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
groundwork that lets you run Relaton inside non-main Ractor workers.

## The Ractor model

Metanorma compiles documents in non-main Ractor workers, where the cost of crossing a Ractor boundary is the cost of sharing state. Relaton has been Ractor-safe since 3.1.60 — `require "relaton"`, a `Relaton::Db`, flavor registration, pubid parsing and bib item (de)serialization all work in non-main Ractors, with `spec/relaton/ractor_spec.rb` as the executable record — and 3.1.67 finishes the remaining shareability work ahead of Ruby 4.1. If you run Relaton inside a worker Ractor, 3.1.67 is the release to upgrade to.

Under that model, state splits in two:

* **Global read-only data** is shared read-only across Ractors.
* **Context** — configuration, caches, locks — is per Ractor.

Nothing mutable crosses a Ractor boundary implicitly. Load-time immutable data is deep-frozen and made shareable so every Ractor reads the same objects; everything mutable or carrying identity is owned by that Ractor's `Relaton::Context`.

Relaton 3.1.67 makes that split explicit in the core:

* `Relaton.prepare!` and the tier-1 shareability sweep (#912–#914) land in [PR #922](https://github.com/relaton/relaton/pull/922);
* the remaining module-level state moves into per-Ractor `Relaton::Context` slots (#915–#919, #921) in [PR #924](https://github.com/relaton/relaton/pull/924);
* lookup tables such as `iso639` are shareable too ([PR #933](https://github.com/relaton/relaton/pull/933)), with `Shareable.deep_freeze` for read-only tables.

### Why shareability is a sweep, not a switch

A Ractor can only read another Ractor's object if it is shareable — for the Ruby core, frozen, and deeply so: `[1].freeze` and `%w[a b].freeze` are not shareable when their elements are still mutable. A non-main Ractor that reads a constant holding a non-shareable object raises `Ractor::IsolationError`. The audit behind the sweep (relaton#911) found 131 unshareable constants under `Relaton`; the sweep deep-freezes them at load, and `spec/relaton/tier1_shareable_spec.rb` now walks every constant under `Relaton` after loading `lib/relaton/**` and fails on anything unshareable outside its two-entry allowlist — the load-time model-declaration Proc tables (`Bib::ItemShared::ATTRIBUTES` and `XML_BODY`), which are read only while the main Ractor loads a model.

`Shareable.deep_freeze` is the one helper: it freezes the value and every String, Array and Hash it reaches, in place, at load. It refuses an object with identity — a URI, a client — on purpose, because that is Context, not tier-1 state.

### Per-Ractor state with `Relaton::Context`

A slot is fetched from the current Ractor's context and built on demand:

```ruby
slot = Relaton::Context.current.fetch(:slot) { build }
```

`Relaton::Context` also provides `Context.seal` and `Context.adopt`.

One Context belongs to one Ractor: `Context.current` reads the Ractor's own store, shared by that Ractor's threads and invisible to every other Ractor. On engines without Ractor the process has a single context. Your worker Ractor seeds its context on its first `.current` call — call it once at the top of a Ractor block before you spawn threads inside it.

The Context owns everything that cannot be shared: the Db, Logger, Index and Sdo configuration, the flavor registry, the index pool, the equivalence tables and the index file locks; the lazy singletons, from the HTTP agents and the `Un` token generator to the crawler state of the `Bsi` and `W3c` flavors; the loaded tables such as `Nist::Cswp` and `Org::Schemes`; and the bounded pubid parse memo (`Core::Processor.cached_pubid`). Each owner exposes a public reset seam (`Db.reset_configuration!`, `Index.reset_configuration!`, `Equivalence.reset!`, and the rest) so the specs can drop a slot without reaching inside it.

### `Relaton.prepare!`, and what a worker may not do

A non-main Ractor must never load gem code. Ruby does not refuse the `require` — the file runs, and its constants land in the process-wide table — but every object the file created belongs to the worker that required it, so the worker raises on the first unshareable constant it reads back, and the flavor's autoload is spent for the whole process. A worker that loads flavor code does not fail loudly; it poisons the process.

`Relaton.prepare!` is the explicit channel. Run it in the main Ractor before you spawn workers: it loads, per flavor, what that flavor's runtime path needs, forces every pending `autoload` under the prepared namespaces and the gem's shared fetch components, and requires `pubid`:

```ruby
Relaton.prepare!                        # every registered flavor
Relaton.prepare!(:iso, :iec)            # only the flavors this process will use
snapshot = Relaton::Context.seal        # configuration — the other half
Ractor.new(snapshot) do |sealed|
  Relaton::Context.adopt(sealed)
  Relaton::Db.new(nil, nil).fetch("ISO 9001", nil, {})
end
```

It is idempotent and returns the processors it prepared. Your worker Ractor builds its own registry from the classes the main Ractor already loaded — about 1 ms for the 43 flavors, against roughly 0.7 ms per path for a `require` under a Ractor — while its indexes are still reloaded per Ractor, because context is per-Ractor by design.

The last step of `prepare!` publishes the lutaml-model state: every loaded model class has its compiled seed methods and XML rule records built in the main Ractor via lutaml-model's `publish_ractor_state!`. Ruby 4.1 refuses the class modification a worker would otherwise make on its first transform ("can not modify … because it is created by another Ractor", relaton#940), so a model first parsed in a worker raised. The two classes lutaml-model does not publish declare their own accessors at load: `Relaton::Bib::ItemData` and `Relaton::Bibcollection`.

## The native stack, rebuilt for Ruby 4.1

The native gem stack was rebuilt for Ruby 4.1: `parsanol`, `lutaml`, `yeptris`,
`teptris`, `unibuf`, `expressir`, and `moxml`. Relaton 3.1.68's CI now requires
a Ruby 4.1 matrix leg ([PR #936](https://github.com/relaton/relaton/pull/936)).

These are the native gems the gem's parse and serialize paths run through — the
PARG front end (`parsanol`), the EXPRESS parser (`expressir`), the LutaML model
and XML layers (`lutaml`, `moxml`), the YAML and TOML engines (`yeptris`,
`teptris`), and `unibuf`. Each ships a compiled component built against the
Ruby ABI, so a new Ruby major release needs the whole set rebuilt before Relaton
can run the new interpreter in CI. With the rebuild in place and the 3.1.68
matrix leg added, the combination is exercised on every change rather than only
at release time.

## Limitations

The Ractor-safe core does not make state free: each worker Ractor still
builds its own registry and reloads its indexes, because context is
per-Ractor by design. One rule is deliberate — a non-main Ractor must
never load gem code, so call `Relaton.prepare!` in the main Ractor for
every flavor the process will use before spawning workers. The two
model-declaration Proc tables, `Bib::ItemShared::ATTRIBUTES` and
`XML_BODY`, stay outside the tier-1 shareability sweep because they are
read only while the main Ractor loads a model.

## Install

Install the release with:

```console
$ gem install relaton -v 3.1.67
```

Relaton is at [github.com/relaton/relaton](https://github.com/relaton/relaton).
If you hit a path that still loads gem code inside a worker Ractor,
[file an issue](https://github.com/relaton/relaton/issues).
