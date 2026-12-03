import { abstractOf, languagesOf, publishedDate, publisherLinks, publisherName, titleOf } from "../src/lib/record";
import { jsonLdScriptBody, RELATON_INDEX_CATALOG, SITE_ORIGIN } from "../src/lib/catalog";
import { documentUrl } from "./api";

export { SITE_ORIGIN };

export interface RecordContext {
  key: string;
  canonicalUrl: string;
  markdownUrl: string;
  repositoryUrl: string | null;
  indexedAt: string | null;
}

export function recordJsonLd(doc: unknown, context: RecordContext): Record<string, unknown> {
  const title = titleOf(doc);
  const publisher = publisherName(doc);
  const sameAs = publisherLinks(doc).map((link) => link.url);
  const languages = languagesOf(doc);
  const name = title ? `${context.key} — ${title}` : context.key;

  const about: Record<string, unknown> = {
    "@type": "CreativeWork",
    name: title ?? context.key,
    identifier: context.key,
  };
  const datePublished = publishedDate(doc);
  if (datePublished) about.datePublished = datePublished;
  if (publisher) about.publisher = { "@type": "Organization", name: publisher };
  if (sameAs.length > 0) about.sameAs = sameAs;
  if (languages.length > 0) about.inLanguage = languages;

  const dataset: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name,
    identifier: context.key,
    url: context.canonicalUrl,
    description: abstractOf(doc) ?? `Bibliographic record for ${name} in the Relaton Index.`,
    about,
    includedInDataCatalog: RELATON_INDEX_CATALOG,
    distribution: [
      { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: documentUrl(context.key) },
      { "@type": "DataDownload", encodingFormat: "application/yaml", contentUrl: documentUrl(context.key, "yaml") },
      { "@type": "DataDownload", encodingFormat: "application/xml", contentUrl: documentUrl(context.key, "xml") },
      { "@type": "DataDownload", encodingFormat: "text/markdown", contentUrl: context.markdownUrl },
    ],
  };
  if (context.repositoryUrl) dataset.isBasedOn = context.repositoryUrl;
  if (context.indexedAt) dataset.dateModified = context.indexedAt;
  return dataset;
}

export function jsonLdScript(data: unknown): string {
  return `<script type="application/ld+json">${jsonLdScriptBody(data)}</script>`;
}
