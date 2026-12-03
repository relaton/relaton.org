import { flavorOf, keyFromPath, primaryDocid, recordPath } from "../src/lib/record";
import {
  fetchCitation,
  fetchDocument,
  fetchFlavors,
  fetchKeyPage,
  findFlavor,
  repositoryUrl,
  type ApiFetch,
  type ApiResult,
} from "./api";
import { SITE_ORIGIN, type RecordContext } from "./jsonld";
import { markdownPath, recordMarkdown } from "./markdown";
import { renderRecordPage } from "./page";
import { MAX_SITEMAP_URLS, SHARD_SIZE, shardCount, sitemapIndex, sitemapShard } from "./sitemap";

export interface AssetFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerDependencies {
  api: ApiFetch;
  assets: AssetFetcher;
}

export const CACHEABLE = "public, max-age=3600, s-maxage=86400";
export const CACHEABLE_PAGE = "public, max-age=300, s-maxage=86400";
const RETRY_AFTER_SECONDS = "30";

const RECORD_PAGE = /^\/records\/[^/]+\/$/;
const RECORD_BARE = /^\/records\/[^/]+$/;
const RECORD_MARKDOWN = /^\/records\/([^/]+)\.md$/;
const SITEMAP_SHARD = /^\/sitemaps\/records\/([a-z0-9-]+)-(\d+)\.xml$/;

function textResponse(body: string, contentType: string, status = 200, cachePolicy = CACHEABLE): Response {
  return new Response(body, {
    status,
    headers: { "content-type": contentType, "cache-control": status === 200 ? cachePolicy : "no-store" },
  });
}

function redirect(path: string): Response {
  return new Response(null, { status: 301, headers: { location: `${SITE_ORIGIN}${path}`, "cache-control": CACHEABLE } });
}

const API_BUSY_STATUS = 503;

function unavailable(failure: { status?: number | null } | null): Response {
  const isBusy = failure?.status === API_BUSY_STATUS;
  const message = isBusy ? "The Relaton API is busy. Retry shortly.\n" : "The Relaton API did not answer. Retry shortly.\n";
  return new Response(message, {
    status: isBusy ? 503 : 502,
    headers: { "content-type": "text/plain; charset=utf-8", "retry-after": RETRY_AFTER_SECONDS, "cache-control": "no-store" },
  });
}

function notFoundText(): Response {
  return textResponse("No record has this identifier.\n", "text/plain; charset=utf-8", 404);
}

async function notFoundPage(request: Request, deps: WorkerDependencies): Promise<Response> {
  const page = await deps.assets.fetch(new Request(new URL("/404", request.url)));
  return textResponse(await page.text(), "text/html; charset=utf-8", 404);
}

async function recordContext(api: ApiFetch, key: string, doc: unknown): Promise<RecordContext> {
  const flavor = flavorOf(doc);
  const entry = await findFlavor(api, flavor);
  return {
    key,
    canonicalUrl: `${SITE_ORIGIN}${recordPath(key)}`,
    markdownUrl: `${SITE_ORIGIN}${markdownPath(key)}`,
    repositoryUrl: repositoryUrl(flavor, entry),
    indexedAt: entry?.indexed_at ?? null,
  };
}

async function recordPage(request: Request, key: string, deps: WorkerDependencies): Promise<Response> {
  const result = await fetchDocument(deps.api, key);
  if (result.kind === "not-found") return notFoundPage(request, deps);
  if (result.kind === "unavailable") return unavailable(result);
  const canonicalKey = primaryDocid(result.body) ?? key;
  if (canonicalKey !== key) return redirect(recordPath(canonicalKey));

  const [context, shell] = await Promise.all([
    recordContext(deps.api, key, result.body),
    deps.assets.fetch(new Request(new URL("/records/", request.url))),
  ]);
  if (!shell.ok) return unavailable(null);
  const html = renderRecordPage(await shell.text(), result.body, context);
  return textResponse(html, "text/html; charset=utf-8", 200, CACHEABLE_PAGE);
}

async function recordMarkdownMirror(key: string, deps: WorkerDependencies): Promise<Response> {
  const result = await fetchDocument(deps.api, key);
  if (result.kind === "not-found") return notFoundText();
  if (result.kind === "unavailable") return unavailable(result);
  const canonicalKey = primaryDocid(result.body) ?? key;
  if (canonicalKey !== key) return redirect(markdownPath(canonicalKey));

  const [context, citation] = await Promise.all([
    recordContext(deps.api, key, result.body),
    fetchCitation(deps.api, key, "iso690"),
  ]);
  return textResponse(recordMarkdown(result.body, { ...context, citation }), "text/markdown; charset=utf-8");
}

async function recordSitemapIndex(deps: WorkerDependencies): Promise<Response> {
  const flavors = await fetchFlavors(deps.api);
  if (flavors.kind !== "ok") return unavailable(flavors);
  return textResponse(sitemapIndex(flavors.body), "application/xml; charset=utf-8");
}

function noSuchSitemap(): Response {
  return textResponse("No such sitemap.\n", "text/plain; charset=utf-8", 404);
}

function logTruncatedShard(flavor: string, shard: number): void {
  console.error(JSON.stringify({ event: "sitemap_truncated", flavor, shard, limit: MAX_SITEMAP_URLS }));
}

async function shardKeys(api: ApiFetch, flavor: string, shard: number, shards: number): Promise<ApiResult<string[]>> {
  let cursor: string | null = null;
  for (let page = 1; page <= shard; page++) {
    const limit = page === shards ? MAX_SITEMAP_URLS : SHARD_SIZE;
    const result = await fetchKeyPage(api, flavor, limit, cursor);
    if (result.kind !== "ok") return result;
    if (page === shard) {
      if (page === shards && result.body.next_cursor) logTruncatedShard(flavor, shard);
      return { kind: "ok", body: result.body.keys ?? [] };
    }
    cursor = result.body.next_cursor;
    if (!cursor) break;
  }
  return { kind: "ok", body: [] };
}

async function recordSitemapShard(flavor: string, shard: number, deps: WorkerDependencies): Promise<Response> {
  const flavors = await fetchFlavors(deps.api);
  if (flavors.kind !== "ok") return unavailable(flavors);
  const entry = flavors.body.find((candidate) => candidate.flavor === flavor);
  const shards = entry ? shardCount(entry) : 0;
  if (!entry || shard < 1 || shard > shards) return noSuchSitemap();

  const keys = await shardKeys(deps.api, flavor, shard, shards);
  if (keys.kind === "not-found") return noSuchSitemap();
  if (keys.kind === "unavailable") return unavailable(keys);
  return textResponse(sitemapShard(keys.body), "application/xml; charset=utf-8");
}

export async function handleRequest(request: Request, deps: WorkerDependencies): Promise<Response> {
  const { pathname } = new URL(request.url);
  if (request.method !== "GET" && request.method !== "HEAD") return deps.assets.fetch(request);

  if (pathname === "/sitemaps/records.xml") return recordSitemapIndex(deps);

  const shardMatch = SITEMAP_SHARD.exec(pathname);
  if (shardMatch) return recordSitemapShard(shardMatch[1], Number(shardMatch[2]), deps);

  const markdownMatch = RECORD_MARKDOWN.exec(pathname);
  if (markdownMatch) {
    const key = keyFromPath(`/records/${markdownMatch[1]}/`);
    return key ? recordMarkdownMirror(key, deps) : notFoundText();
  }

  if (RECORD_BARE.test(pathname)) {
    const key = keyFromPath(pathname);
    return key ? redirect(recordPath(key)) : notFoundPage(request, deps);
  }

  if (RECORD_PAGE.test(pathname)) {
    const key = keyFromPath(pathname);
    return key ? recordPage(request, key, deps) : notFoundPage(request, deps);
  }

  return deps.assets.fetch(request);
}
