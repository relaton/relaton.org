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
available to any Model Context Protocol client. There are two ways to connect,
and both expose the same nine tools:

* **Hosted endpoint** — `https://mcp.relaton.org/mcp` over Streamable HTTP. No
  account, no install.
* **npm package** — `@relaton/mcp` (v0.1.1, published with provenance) over
  stdio: `npx -y @relaton/mcp`.

The server lives in
[relaton/relaton-mcp](https://github.com/relaton/relaton-mcp) and is listed in
the official MCP registry as `org.relaton/mcp`.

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

## Connect a client

The hosted endpoint (Streamable HTTP), for Claude Desktop, Cursor and other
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
`~/Library/Application Support/Claude/claude_desktop_config.json`; Cursor's is
at `~/.cursor/mcp.json`.

## Try it from the shell

The hosted endpoint speaks JSON-RPC over HTTP:

```sh
curl -s https://mcp.relaton.org/mcp \
  -H 'content-type: application/json' \
  -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call",
       "params":{"name":"search","arguments":{"q":"ISO 9001","limit":3}}}'
```

The `search` tool returns the same JSON payload as `GET /v3/search`: each item
carries its `key`, `flavor`, `title`, `year`, `availability`, and an `exports`
map with `bibtex`, `ris`, `csl-json`, `xml` and `yaml` URLs.

## Coverage

About 48 SDOs and more than 1.3M documents — ISO, IEC, ITU, IEEE, NIST, BIPM,
OGC, IETF, ETSI, BSI and others — served from
[api.relaton.org](https://api.relaton.org). See
[relaton/relaton-mcp](https://github.com/relaton/relaton-mcp) for the client
configuration and the tool reference.
