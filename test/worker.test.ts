import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import iso9001 from "./fixtures/iso-9001-2015.json";
import { handleRequest, type WorkerDependencies } from "../worker/handler";
import { edgeCacheKey } from "../worker/index";

const API = "https://api.relaton.org";

afterEach(() => {
  vi.restoreAllMocks();
});
const SITE = "https://www.relaton.org";

const SHELL = `<!doctype html><html lang="en"><head>
<title>Record Explorer — Relaton</title>
<meta name="description" content="Search the Relaton Index.">
<link rel="canonical" href="https://www.relaton.org/records/">
<meta property="og:title" content="Record Explorer — Relaton">
<script type="application/ld+json">{"@type":"DataCatalog"}</script>
</head><body><main><h1>Record Explorer</h1><div id="record-ssr" data-astro-cid-b6jyvnjb></div></main></body></html>`;

const NOT_FOUND_PAGE = "<!doctype html><html><body><h1>Page not found</h1></body></html>";

const FLAVORS = {
  flavors: [
    { flavor: "iso", repo: "relaton/relaton-data-iso", indexed_at: "2026-12-02T12:41:43.547Z", doc_count: 80462 },
    { flavor: "cie", repo: "relaton/relaton-data-cie", indexed_at: "2026-11-28T23:55:08.723Z", doc_count: 3 },
    { flavor: "empty", repo: "relaton/relaton-data-empty", indexed_at: null, doc_count: null },
  ],
};

const CIE_KEYS = ["CIE 001-1980", "CIE A&B <1>"];

function isoKeys(count: number): string[] {
  return Array.from({ length: count }, (_, i) => `ISO ${i}`);
}

function keyPage(keys: string[], url: URL): Response {
  const limit = Number(url.searchParams.get("limit") ?? "10000");
  const cursor = url.searchParams.get("cursor");
  const start = cursor ? keys.indexOf(atob(cursor)) + 1 : 0;
  const end = start + limit;
  const nextCursor = end < keys.length ? btoa(keys[end - 1]) : null;
  return json({ keys: keys.slice(start, end), next_cursor: nextCursor, total: keys.length });
}

interface Call {
  url: string;
  method: string;
  body: string | null;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

interface Overrides {
  documentStatus?: number;
  documentBody?: unknown;
  documentResponse?: () => Promise<Response>;
  flavorsResponse?: () => Promise<Response>;
  keysResponse?: (url: URL) => Promise<Response>;
  isoKeyCount?: number;
}

function dependencies(overrides: Overrides = {}) {
  const calls: Call[] = [];
  const api = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push({ url, method: init?.method ?? "GET", body: (init?.body as string | undefined) ?? null });
    if (url.startsWith(`${API}/v3/documents/keys?`)) {
      const keysUrl = new URL(url);
      if (overrides.keysResponse) return overrides.keysResponse(keysUrl);
      const flavor = keysUrl.searchParams.get("flavor");
      if (flavor === "cie") return keyPage(CIE_KEYS, keysUrl);
      if (flavor === "iso") return keyPage(isoKeys(overrides.isoKeyCount ?? 80462), keysUrl);
      return json({ title: "Not Found", status: 404 }, 404);
    }
    if (url.startsWith(`${API}/v3/documents/`)) {
      if (overrides.documentResponse) return overrides.documentResponse();
      if (overrides.documentStatus === 503) {
        return json({ type: `${API}/problems/overloaded`, title: "Dataset busy", status: 503 }, 503);
      }
      if (url.includes("ISO%209001%3A2015") || url.includes("iso%209001%3A2015")) {
        return json(overrides.documentBody ?? iso9001, overrides.documentStatus ?? 200);
      }
      return json({ title: "Not found", status: 404 }, 404);
    }
    if (url === `${API}/v3/cite`) return json({ citation: "ISO 9001:2015, Quality management systems" });
    if (url === `${API}/v3/flavors`) return overrides.flavorsResponse ? overrides.flavorsResponse() : json(FLAVORS);
    return json({ title: "Not found" }, 404);
  };
  const assets = {
    fetch: async (input: RequestInfo | URL): Promise<Response> => {
      const url = new URL(String(input instanceof Request ? input.url : input));
      if (url.pathname === "/records/") return new Response(SHELL, { headers: { "content-type": "text/html" } });
      if (url.pathname === "/404") return new Response(NOT_FOUND_PAGE, { headers: { "content-type": "text/html" } });
      return new Response(`asset ${url.pathname}`, { status: 200 });
    },
  };
  const deps: WorkerDependencies = { api, assets };
  return { deps, calls };
}

function get(path: string) {
  return new Request(`${SITE}${path}`);
}

function jsonLdBlocks(html: string): Record<string, unknown>[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

describe("record page", () => {
  it("renders the record into the explorer shell", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/html/);
    expect(html).toContain("<title>ISO 9001:2015 — Quality management systems - Requirements — Relaton</title>");
    expect(html).toContain('<link rel="canonical" href="https://www.relaton.org/records/ISO%209001%3A2015/" />');
    expect(html).toContain(
      '<link rel="alternate" type="text/markdown" href="https://www.relaton.org/records/ISO%209001%3A2015.md" />',
    );
    expect(html).toMatch(/<meta name="description" content="ISO 9001:2015 specifies requirements[^"]*" \/>/);
    expect(html).not.toContain("Search the Relaton Index.");
    expect(html).toContain('href="https://www.iso.org/standard/62085.html"');
    expect(html).toContain('href="/records/ISO%209001%3A2008/"');
    expect(html).toContain('<div id="record-ssr" data-astro-cid-b6jyvnjb data-record-key="ISO 9001:2015">');
  });

  it("shows the provenance of the record", async () => {
    const { deps } = dependencies();
    const html = await (await handleRequest(get("/records/ISO%209001%3A2015/"), deps)).text();

    expect(html).toContain("<h3>Provenance</h3>");
    expect(html).toContain(
      '<dt>Source repository</dt><dd><a href="https://github.com/relaton/relaton-data-iso" rel="noopener noreferrer">relaton/relaton-data-iso</a></dd>',
    );
    expect(html).toContain("<dt>Indexed</dt><dd>2026-12-02</dd>");
  });

  it("shows the fallback repository and no index date when the flavor list fails", async () => {
    const { deps } = dependencies({ flavorsResponse: async () => new Response("bad gateway", { status: 502 }) });
    const html = await (await handleRequest(get("/records/ISO%209001%3A2015/"), deps)).text();

    expect(html).toContain('href="https://github.com/relaton/relaton-data-iso"');
    expect(html).not.toContain("<dt>Indexed</dt>");
  });

  it("replaces the catalog JSON-LD with a record Dataset", async () => {
    const { deps } = dependencies();
    const html = await (await handleRequest(get("/records/ISO%209001%3A2015/"), deps)).text();
    const blocks = jsonLdBlocks(html);

    expect(blocks).toHaveLength(1);
    const dataset = blocks[0] as Record<string, any>;
    expect(dataset["@context"]).toBe("https://schema.org");
    expect(dataset["@type"]).toBe("Dataset");
    expect(dataset.url).toBe("https://www.relaton.org/records/ISO%209001%3A2015/");
    expect(dataset.identifier).toBe("ISO 9001:2015");
    expect(dataset.includedInDataCatalog["@type"]).toBe("DataCatalog");
    expect(dataset.isBasedOn).toBe("https://github.com/relaton/relaton-data-iso");
    expect(dataset.dateModified).toBe("2026-12-02T12:41:43.547Z");
    expect(dataset.about).toMatchObject({
      "@type": "CreativeWork",
      identifier: "ISO 9001:2015",
      datePublished: "2015-09-22",
      publisher: { "@type": "Organization", name: "International Organization for Standardization" },
    });
    expect(dataset.about.sameAs).toContain("https://www.iso.org/standard/62085.html");
    expect(dataset.distribution.map((d: { encodingFormat: string }) => d.encodingFormat)).toEqual([
      "application/json",
      "application/yaml",
      "application/xml",
      "text/markdown",
    ]);
  });

  it("escapes markup that comes from the record", async () => {
    const hostile = {
      ...iso9001,
      title: [{ language: "en", type: "main", content: "</script><script>alert(1)</script>" }],
      abstract: [{ language: "en", content: '"><img src=x onerror=alert(1)>' }],
    };
    const { deps } = dependencies({ documentBody: hostile });
    const html = await (await handleRequest(get("/records/ISO%209001%3A2015/"), deps)).text();

    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<img src=x");
    expect(jsonLdBlocks(html)[0].name).toContain("</script>");
  });

  it("keeps replacement patterns in record text as literal text", async () => {
    const dollars = {
      ...iso9001,
      title: [{ language: "en", type: "main", content: "Cost in $' and $`" }],
      abstract: [{ language: "en", content: "Uses $& here" }],
    };
    const { deps } = dependencies({ documentBody: dollars });
    const html = await (await handleRequest(get("/records/ISO%209001%3A2015/"), deps)).text();

    expect(html).toContain("<title>ISO 9001:2015 — Cost in $&#39; and $` — Relaton</title>");
    expect(html).toContain('<meta name="description" content="Uses $&amp; here" />');
    expect(html.match(/<title>/g)).toHaveLength(1);
  });

  it("redirects a path without the trailing slash", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/ISO%209001%3A2015"), deps);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(`${SITE}/records/ISO%209001%3A2015/`);
  });

  it("redirects a non-canonical key to the primary docidentifier", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/iso%209001%3A2015/"), deps);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(`${SITE}/records/ISO%209001%3A2015/`);
  });

  it("serves the site 404 page for an unknown key", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/NOPE%201/"), deps);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain("Page not found");
  });

  it("answers 503 with Retry-After when the API is busy, and does not cache it", async () => {
    const { deps } = dependencies({ documentStatus: 503 });
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("30");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("answers 502 when the API refuses the subrequest, and logs the real status", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({
      documentResponse: async () => new Response("error code: 1042", { status: 403 }),
    });
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);

    expect(res.status).toBe(502);
    expect(await res.text()).toBe("The Relaton API did not answer. Retry shortly.\n");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(log).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(log.mock.calls[0][0]));
    expect(entry).toEqual({
      event: "api_error",
      url: `${API}/v3/documents/ISO%209001%3A2015`,
      status: 403,
      body: "error code: 1042",
    });
  });

  it("answers 502 and logs the error when the subrequest throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({
      documentResponse: async () => {
        throw new TypeError("fetch failed");
      },
    });
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);

    expect(res.status).toBe(502);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toEqual({
      event: "api_error",
      url: `${API}/v3/documents/ISO%209001%3A2015`,
      status: null,
      error: "TypeError: fetch failed",
    });
  });

  it("logs a 503 from the API and keeps the busy answer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({ documentStatus: 503 });
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);

    expect(res.status).toBe(503);
    expect(await res.text()).toBe("The Relaton API is busy. Retry shortly.\n");
    expect(JSON.parse(String(log.mock.calls[0][0])).status).toBe(503);
  });

  it("logs a failed flavor lookup and still renders the page", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({ flavorsResponse: async () => new Response("bad gateway", { status: 502 }) });
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);

    expect(res.status).toBe(200);
    expect(JSON.parse(String(log.mock.calls[0][0]))).toMatchObject({ url: `${API}/v3/flavors`, status: 502 });
  });

  it("passes the explorer index and other paths to the static assets", async () => {
    const { deps } = dependencies();
    expect(await (await handleRequest(get("/records/"), deps)).text()).toContain("Record Explorer");
    expect(await (await handleRequest(get("/topics/"), deps)).text()).toBe("asset /topics/");
  });

  it("keeps a record page in browsers for a short time only", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/ISO%209001%3A2015/"), deps);
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=86400");
  });
});

describe("sitemap errors", () => {
  it("answers 502 when the flavor list fails with a non-busy status", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({ flavorsResponse: async () => new Response("error code: 1042", { status: 403 }) });
    expect((await handleRequest(get("/sitemaps/records.xml"), deps)).status).toBe(502);
  });
});

describe("worker configuration", () => {
  it("sends subrequests to the public internet, so same-zone Workers answer", () => {
    const config = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
    expect(config).toMatch(/"compatibility_flags":\s*\[[^\]]*"global_fetch_strictly_public"/);
  });
});

describe("markdown mirror", () => {
  it("renders the record as markdown with a citation and provenance", async () => {
    const { deps, calls } = dependencies();
    const res = await handleRequest(get("/records/ISO%209001%3A2015.md"), deps);
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(body).toMatch(/^---\nidentifier: "ISO 9001:2015"\n/);
    expect(body).toContain('canonical: "https://www.relaton.org/records/ISO%209001%3A2015/"');
    expect(body).toContain("# ISO 9001:2015 — Quality management systems - Requirements");
    expect(body).toContain("- Published: 2015-09-22");
    expect(body).toContain("- Status: 95.99");
    expect(body).toContain("- [Publisher page](https://www.iso.org/standard/62085.html)");
    expect(body).toContain("- obsoletes: [ISO 9001:2008](https://www.relaton.org/records/ISO%209001%3A2008.md) (2008-11-13)");
    expect(body).toContain("ISO 9001:2015, Quality management systems");
    expect(body).toContain("https://github.com/relaton/relaton-data-iso");
    const cite = calls.find((c) => c.url === `${API}/v3/cite`);
    expect(JSON.parse(cite!.body!)).toEqual({ key: "ISO 9001:2015", style: "iso690" });
  });

  it("answers 404 in plain text for an unknown key", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/records/NOPE%201.md"), deps);
    expect(res.status).toBe(404);
  });
});

describe("record sitemaps", () => {
  it("lists one shard per 40,000 records of each flavor", async () => {
    const { deps } = dependencies();
    const res = await handleRequest(get("/sitemaps/records.xml"), deps);
    const xml = await res.text();

    expect(res.headers.get("content-type")).toBe("application/xml; charset=utf-8");
    expect(xml).toContain("<sitemapindex");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([
      `${SITE}/sitemaps/records/iso-1.xml`,
      `${SITE}/sitemaps/records/iso-2.xml`,
      `${SITE}/sitemaps/records/iso-3.xml`,
      `${SITE}/sitemaps/records/cie-1.xml`,
    ]);
    expect(xml).toContain("<lastmod>2026-12-02T12:41:43.547Z</lastmod>");
  });

  it("lists the record URLs of one shard, escaped", async () => {
    const { deps } = dependencies();
    const xml = await (await handleRequest(get("/sitemaps/records/cie-1.xml"), deps)).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual([`${SITE}/records/CIE%20001-1980/`, `${SITE}/records/CIE%20A%26B%20%3C1%3E/`]);
  });

  it("slices a large flavor into shards by walking the key listing", async () => {
    const { deps, calls } = dependencies();
    const xml = await (await handleRequest(get("/sitemaps/records/iso-3.xml"), deps)).text();
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toHaveLength(462);
    expect(locs[0]).toBe(`${SITE}/records/ISO%2080000/`);
    const keyCalls = calls.filter((call) => call.url.startsWith(`${API}/v3/documents/keys?`)).map((call) => new URL(call.url));
    expect(keyCalls.map((url) => url.searchParams.get("limit"))).toEqual(["40000", "40000", "50000"]);
    expect(keyCalls.map((url) => url.searchParams.get("cursor"))).toEqual([null, btoa("ISO 39999"), btoa("ISO 79999")]);
    expect(calls.some((call) => call.url.includes("/collections/"))).toBe(false);
  });

  it("lists every record of a flavor once across its shards", async () => {
    const { deps } = dependencies();
    const locs: string[] = [];
    for (const shard of [1, 2, 3]) {
      const xml = await (await handleRequest(get(`/sitemaps/records/iso-${shard}.xml`), deps)).text();
      locs.push(...[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
    }
    expect(locs).toHaveLength(FLAVORS.flavors[0].doc_count);
    expect(new Set(locs).size).toBe(locs.length);
  });

  it("puts keys past doc_count in the last shard", async () => {
    const { deps } = dependencies({ isoKeyCount: 80500 });
    const xml = await (await handleRequest(get("/sitemaps/records/iso-3.xml"), deps)).text();
    expect([...xml.matchAll(/<loc>/g)]).toHaveLength(500);
  });

  it("answers an empty shard when the listing ends before it", async () => {
    const { deps } = dependencies({ isoKeyCount: 30000 });
    const res = await handleRequest(get("/sitemaps/records/iso-3.xml"), deps);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain("<url>");
  });

  it("logs the keys that do not fit in the last shard", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({ isoKeyCount: 130001 });
    const xml = await (await handleRequest(get("/sitemaps/records/iso-3.xml"), deps)).text();
    expect([...xml.matchAll(/<loc>/g)]).toHaveLength(50000);
    expect(log).toHaveBeenCalledWith(JSON.stringify({ event: "sitemap_truncated", flavor: "iso", shard: 3, limit: 50000 }));
  });

  it("answers 404 when the key listing does not know the flavor", async () => {
    const { deps } = dependencies({ keysResponse: async () => json({ title: "Not Found", status: 404 }, 404) });
    expect((await handleRequest(get("/sitemaps/records/iso-1.xml"), deps)).status).toBe(404);
  });

  it("answers 503 when an earlier page of the key listing is busy", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { deps } = dependencies({
      keysResponse: async (url) =>
        url.searchParams.get("cursor") ? json({ title: "Dataset busy", status: 503 }, 503) : keyPage(isoKeys(80462), url),
    });
    expect((await handleRequest(get("/sitemaps/records/iso-3.xml"), deps)).status).toBe(503);
  });

  it("answers 503 when the key listing is busy, else 502", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const busy = dependencies({ keysResponse: async () => json({ title: "Dataset busy", status: 503 }, 503) });
    expect((await handleRequest(get("/sitemaps/records/iso-1.xml"), busy.deps)).status).toBe(503);
    const broken = dependencies({ keysResponse: async () => new Response("error", { status: 500 }) });
    expect((await handleRequest(get("/sitemaps/records/iso-1.xml"), broken.deps)).status).toBe(502);
  });

  it("answers 404 for a shard past the end or an unknown flavor", async () => {
    const { deps } = dependencies();
    expect((await handleRequest(get("/sitemaps/records/iso-4.xml"), deps)).status).toBe(404);
    expect((await handleRequest(get("/sitemaps/records/iso-0.xml"), deps)).status).toBe(404);
    expect((await handleRequest(get("/sitemaps/records/nope-1.xml"), deps)).status).toBe(404);
  });
});

describe("edge cache key", () => {
  it("drops the query and adds the deploy version", () => {
    const key = edgeCacheKey(new Request(`${SITE}/records/ISO%209001%3A2015/?q=ISO+9001`), "v-123");
    expect(key.url).toBe(`${SITE}/records/ISO%209001%3A2015/?deploy=v-123`);
  });

  it("works without version metadata", () => {
    expect(edgeCacheKey(new Request(`${SITE}/sitemaps/records.xml?x=1`), null).url).toBe(
      `${SITE}/sitemaps/records.xml?deploy=unknown`,
    );
  });
});
