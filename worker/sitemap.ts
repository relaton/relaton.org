import { recordPath } from "../src/lib/record";
import type { FlavorEntry, ManifestEntry } from "./api";
import { SITE_ORIGIN } from "./jsonld";

export const SHARD_SIZE = 40_000;

function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function shardCount(entry: FlavorEntry): number {
  return Math.ceil((entry.doc_count ?? 0) / SHARD_SIZE);
}

export function shardPath(flavor: string, shard: number): string {
  return `/sitemaps/records/${flavor}-${shard}.xml`;
}

export function sitemapIndex(flavors: FlavorEntry[]): string {
  const sitemaps = flavors.flatMap((entry) =>
    Array.from({ length: shardCount(entry) }, (_, i) => {
      const lastmod = entry.indexed_at ? `<lastmod>${escapeXml(entry.indexed_at)}</lastmod>` : "";
      return `<sitemap><loc>${escapeXml(`${SITE_ORIGIN}${shardPath(entry.flavor, i + 1)}`)}</loc>${lastmod}</sitemap>`;
    }),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...sitemaps,
    "</sitemapindex>",
    "",
  ].join("\n");
}

export function shardEntries(entries: ManifestEntry[], shard: number, shards: number): ManifestEntry[] {
  const start = (shard - 1) * SHARD_SIZE;
  return shard === shards ? entries.slice(start) : entries.slice(start, start + SHARD_SIZE);
}

export function sitemapShard(entries: ManifestEntry[]): string {
  const urls = entries
    .map((entry) => entry.metadata?.docid)
    .filter((docid): docid is string => typeof docid === "string" && docid.length > 0)
    .map((docid) => `<url><loc>${escapeXml(`${SITE_ORIGIN}${recordPath(docid)}`)}</loc></url>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
}
