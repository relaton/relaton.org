import {
  abstractOf,
  doctypeOf,
  flavorOf,
  indexedDate,
  publishedDate,
  publisherLinks,
  publisherName,
  recordPath,
  relationsOf,
  statusOf,
  titleOf,
} from "../src/lib/record";
import { jsonLdScript, recordJsonLd, type RecordContext } from "./jsonld";

const DESCRIPTION_LENGTH = 200;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function shorten(text: string, length: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length <= length ? flat : `${flat.slice(0, length - 1).trimEnd()}…`;
}

const GITHUB_ORIGIN = "https://github.com/";

function provenanceList(context: RecordContext): string {
  const rows: string[] = [];
  if (context.repositoryUrl) {
    const name = context.repositoryUrl.replace(GITHUB_ORIGIN, "");
    rows.push(
      `<div><dt>Source repository</dt><dd><a href="${escapeHtml(context.repositoryUrl)}" rel="noopener noreferrer">${escapeHtml(name)}</a></dd></div>`,
    );
  }
  const indexed = indexedDate(context.indexedAt);
  if (indexed) rows.push(`<div><dt>Indexed</dt><dd>${escapeHtml(indexed)}</dd></div>`);
  return rows.join("");
}

function recordSummary(doc: unknown, context: RecordContext): string {
  const title = titleOf(doc);
  const rows: [string, string | null][] = [
    ["Published", publishedDate(doc)],
    ["Publisher", publisherName(doc)],
    ["Flavor", flavorOf(doc)],
    ["Type", doctypeOf(doc)],
    ["Status", statusOf(doc)],
  ];
  const meta = rows
    .filter((row): row is [string, string] => Boolean(row[1]))
    .map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`)
    .join("");
  const links = publisherLinks(doc)
    .map(
      (link) =>
        `<li><a href="${escapeHtml(link.url)}" rel="noopener noreferrer">${escapeHtml(link.label)}</a></li>`,
    )
    .join("");
  const abstract = abstractOf(doc);
  const relations = relationsOf(doc)
    .map(
      (relation) =>
        `<li>${escapeHtml(relation.type)}: <a href="${escapeHtml(recordPath(relation.docid))}">${escapeHtml(relation.docid)}</a>${relation.date ? ` (${escapeHtml(relation.date)})` : ""}</li>`,
    )
    .join("");

  const provenance = provenanceList(context);

  return [
    `<article class="record-ssr">`,
    `<h2>${escapeHtml(context.key)}</h2>`,
    title ? `<p class="record-ssr-title">${escapeHtml(title)}</p>` : "",
    meta ? `<dl>${meta}</dl>` : "",
    abstract ? `<p>${escapeHtml(abstract)}</p>` : "",
    links ? `<h3>Get the document</h3><ul>${links}</ul>` : "",
    relations ? `<h3>Relations</h3><ul>${relations}</ul>` : "",
    provenance ? `<h3>Provenance</h3><dl>${provenance}</dl>` : "",
    `<p><a href="${escapeHtml(context.markdownUrl)}">Markdown version</a></p>`,
    `</article>`,
  ].join("");
}

export function renderRecordPage(shell: string, doc: unknown, context: RecordContext): string {
  const title = titleOf(doc);
  const pageTitle = escapeHtml(`${context.key}${title ? ` — ${title}` : ""} — Relaton`);
  const description = escapeHtml(
    shorten(abstractOf(doc) ?? `${context.key}${title ? `: ${title}` : ""}. Bibliographic record in the Relaton Index.`, DESCRIPTION_LENGTH),
  );
  const canonical = escapeHtml(context.canonicalUrl);
  const head = [
    `<link rel="alternate" type="text/markdown" href="${escapeHtml(context.markdownUrl)}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:description" content="${description}" />`,
    jsonLdScript(recordJsonLd(doc, context)),
  ].join("\n");

  return shell
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${pageTitle}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${description}" />`)
    .replace(/<link rel="canonical"[^>]*>/, () => `<link rel="canonical" href="${canonical}" />`)
    .replace(/<meta property="og:title"[^>]*>/, () => `<meta property="og:title" content="${pageTitle}" />`)
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace("</head>", () => `${head}\n</head>`)
    .replace(
      /<div id="record-ssr"([^>]*)><\/div>/,
      (_match, attributes: string) =>
        `<div id="record-ssr"${attributes} data-record-key="${escapeHtml(context.key)}">${recordSummary(doc, context)}</div>`,
    );
}
