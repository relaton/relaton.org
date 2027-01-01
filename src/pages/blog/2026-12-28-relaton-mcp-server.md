---
layout: ../../layouts/BlogPost.astro
title: "Introducing the Relaton MCP server"
date: 2026-12-28
authors:
  - "Ronald Tse"
description: "The Relaton Index is now available over the Model Context Protocol: a hosted Streamable HTTP endpoint, an npm package, and nine tools wrapping api.relaton.org v3."
---

## The Relaton Index, now speaking MCP

The Relaton MCP server makes the Relaton Index — around 48 SDOs and 1.3M+
documents, from ISO, IEC, ITU, IEEE, NIST, BIPM, OGC, IETF, ETSI, BSI and more —
available to any Model Context Protocol client. You can connect in two ways,
and both expose the same nine tools:

* **Hosted endpoint** — `https://mcp.relaton.org/mcp` over Streamable HTTP. No
  account, no install.
* **npm package** — `@relaton/mcp` (v0.1.1, published with provenance) over
  stdio: `npx -y @relaton/mcp`.

The server lives in
[relaton/relaton-mcp](https://github.com/relaton/relaton-mcp) and is listed in
the official MCP registry as `org.relaton/mcp`.

The Model Context Protocol is how an AI client discovers and calls the tools a server offers: the client asks the server for its tool list and its JSON Schema, then calls a tool by name with arguments, and gets structured content back. The Relaton MCP server makes that surface thin on purpose. It is a stateless transport over the v3 API — no session, no database of its own, no cached copy of the index — so a tool call is a request to `api.relaton.org` and the answer is the API's own answer. The hosted endpoint is public and read-only: you need no account, no API key and no install.

## Nine tools, each one endpoint

Every tool is a thin wrapper over one `api.relaton.org` v3 endpoint: the MCP
layer adds no semantics of its own — discovery, not authority.

| Tool | Backing endpoint | Parameters |
|---|---|---|
| `search` | `GET /v3/search` | `q`, `flavor`, `doctype`, `status`, `year`, `limit` (1–100), `cursor`, `semantic` |
| `resolve` | `GET /v3/resolve` | `q` (identifier string) |
| `cite` | `POST /v3/cite` | `key` or inline `record`; `style` (`iso690`, `chicago`, `apa`, `mla`, `bibtex`, `ris`, `csl-json`); `lang` |
| `get_document` | `GET /v3/documents/{key}` | `key`, `format` (`json`, `xml`, `yaml`) |
| `graph` | `GET /v3/documents/{key}/graph` | `key`, `depth` (1–4) |
| `realizations` | `GET /v3/documents/{key}/realizations` | `key` |
| `timeline` | `GET /v3/documents/{key}/timeline` | `key` |
| `citation_chain` | `GET /v3/citations/{key}/chain` | `key` |
| `updates` | `GET /v3/updates` | `since`, `flavor` |

The tools cover the whole discovery path a client needs. `search` takes a title fragment or an identifier with optional `flavor`, `doctype`, `status`, `year`, `limit` (1–100) and `cursor`, and hybrid retrieval is on by default — the `semantic` flag turns it off. `resolve` runs the identifier through the pubid parser and returns ranked candidate keys, so a client that does not know the exact corpus key starts there. `cite` renders a citation in seven styles — `iso690`, `chicago`, `apa`, `mla`, `bibtex`, `ris` and `csl-json` — from a key or an inline record. `get_document` returns the record as `json`, `xml` or `yaml`; `graph` walks related documents to a depth of 1–4; `realizations` returns the same work across flavors; `timeline` returns the classified, date-ordered publication-history events; `citation_chain` follows the edition chain along the structural relation types; and `updates` lists the dataset changes since a date, optionally for one flavor. Keys are the corpus keys the API uses (for example `ISO 9001:2015`).

## Connect a client

Add the hosted endpoint (Streamable HTTP) to Claude Desktop, Cursor and other
`mcpServers` clients:

```json
{ "mcpServers": { "relaton": { "url": "https://mcp.relaton.org/mcp" } } }
```

The npm package over stdio:

```json
{ "mcpServers": { "relaton": { "command": "npx", "args": ["-y", "@relaton/mcp"] } } }
```

VS Code uses its `servers` block:

```json
{ "servers": { "relaton": { "type": "http", "url": "https://mcp.relaton.org/mcp" } } }
```

The Claude Desktop config is at
`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS or
`%APPDATA%\Claude\claude_desktop_config.json` on Windows, and you can also add
the hosted endpoint without editing files: Settings → Connectors → Add
custom connector, with URL `https://mcp.relaton.org/mcp`. Cursor's config is at
`~/.cursor/mcp.json` globally or `.cursor/mcp.json` in a project, and VS Code's
is at `.vscode/mcp.json`. The npm package runs on Node 20 or later and needs
nothing installed globally; set `RELATON_API_BASE` to point it at a different
API — it defaults to `https://api.relaton.org`.

## Try it from the shell

You can call the hosted endpoint from the shell; it speaks JSON-RPC over HTTP:

```sh
curl -s https://mcp.relaton.org/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"search","arguments":{"q":"ISO 9001","limit":3}}}'
```

The `search` tool returns the same JSON payload as `GET /v3/search`: each item
carries its `key`, `flavor`, `title`, `year`, `availability`, and an `exports`
map with `bibtex`, `ris`, `csl-json`, `xml` and `yaml` URLs. The call is a
plain JSON-RPC `tools/call` over the Streamable HTTP endpoint — `method`,
`params.name` and `params.arguments` — and the response is the tool result
you would see in your client's own UI.

## Privacy, hosting and the registry

The hosted endpoint is a Cloudflare Worker (`mcp-relaton-org`) on the custom
domain `mcp.relaton.org`, also reachable at
`mcp-relaton-org.relaton.workers.dev`; `GET /healthz` reports service health.
There are no accounts: the endpoint is public and read-only, with no sign-up, no
API key and no cookies. There is no telemetry — neither the server nor the npm
package records queries, sets analytics or phones home, and the Worker only
writes its own logs. The only network destination is
`https://api.relaton.org` (the Relaton Index), or whatever `RELATON_API_BASE`
points the stdio server at.

The Worker also carries the groundwork for authenticated use: OAuth 2.1 (RFC
9728) support serving `/.well-known/oauth-protected-resource` and enforced
Bearer token introspection when `OAUTH_REQUIRED=true` is set. It defaults to
off so the public read-only tools stay accessible to registry clients until
write scopes exist. The npm package `@relaton/mcp` (v0.1.1) is published with
provenance through npm Trusted Publishing (OIDC, no tokens), and the registry
entry `org.relaton/mcp` is domain-verified with a DNS TXT record; its
`server.json` also declares the npm package, so the listing carries the
`npx @relaton/mcp` install path.

## Limitations

The hosted endpoint is read-only and has no accounts: write scopes do not
exist yet, and the OAuth 2.1 support in the Worker stays off by default.
The server keeps no state of its own — no session, no database, no cached
copy of the index — so every tool result is the `api.relaton.org` answer
at the moment you call it. The stdio package requires Node 20 or later.

## Coverage

About 48 SDOs and more than 1.3M documents — ISO, IEC, ITU, IEEE, NIST, BIPM,
OGC, IETF, ETSI, BSI and others — served from
[api.relaton.org](https://api.relaton.org). See
[relaton/relaton-mcp](https://github.com/relaton/relaton-mcp) for the client
configuration and the tool reference.

The index behind the tools is the same one the API serves: the `relaton-data-*`
datasets of the standards bodies, refreshed from their sources and indexed per
flavor, with the availability and access metadata of each record available in
every tool result. Because the MCP server adds no state of its own, a document
returned by `get_document` is the record the API holds at that moment, and a
`search` result carries the same `key`, `flavor`, `year` and `availability`
fields a direct call returns. A client that wants to work from an identifier it
was handed, rather than a topic, calls `resolve` first and then passes the
ranked key it picks to `get_document`, `cite` or `graph`.
