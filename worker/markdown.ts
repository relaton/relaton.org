import {
  abstractOf,
  doctypeOf,
  flavorOf,
  languagesOf,
  publishedDate,
  publisherLinks,
  publisherName,
  recordPath,
  relationsOf,
  statusOf,
  titleOf,
} from "../src/lib/record";
import { documentUrl } from "./api";
import { SITE_ORIGIN, type RecordContext } from "./jsonld";

export interface MarkdownContext extends RecordContext {
  citation: string | null;
}

function linkText(text: string): string {
  return text.replace(/([\\[\]])/g, "\\$1");
}

export function markdownPath(key: string): string {
  return `${recordPath(key).slice(0, -1)}.md`;
}

export function recordMarkdown(doc: unknown, context: MarkdownContext): string {
  const title = titleOf(doc);
  const flavor = flavorOf(doc);
  const frontMatter: [string, string | null][] = [
    ["identifier", context.key],
    ["title", title],
    ["canonical", context.canonicalUrl],
    ["flavor", flavor],
    ["source_repository", context.repositoryUrl],
    ["indexed_at", context.indexedAt],
  ];
  const facts: [string, string | null][] = [
    ["Identifier", context.key],
    ["Published", publishedDate(doc)],
    ["Publisher", publisherName(doc)],
    ["Flavor", flavor],
    ["Type", doctypeOf(doc)],
    ["Status", statusOf(doc)],
    ["Languages", languagesOf(doc).join(", ") || null],
  ];
  const lines: string[] = [
    "---",
    ...frontMatter.filter(([, value]) => value).map(([name, value]) => `${name}: ${JSON.stringify(value)}`),
    "---",
    "",
    `# ${context.key}${title ? ` — ${title}` : ""}`,
    "",
    ...facts.filter(([, value]) => value).map(([label, value]) => `- ${label}: ${value}`),
  ];

  const abstract = abstractOf(doc);
  if (abstract) lines.push("", "## Abstract", "", abstract);

  const links = publisherLinks(doc);
  if (links.length > 0) {
    lines.push("", "## Get the document", "", ...links.map((link) => `- [${linkText(link.label)}](${link.url})`));
  }

  const relations = relationsOf(doc);
  if (relations.length > 0) {
    lines.push(
      "",
      "## Relations",
      "",
      ...relations.map(
        (relation) =>
          `- ${relation.type}: [${linkText(relation.docid)}](${SITE_ORIGIN}${markdownPath(relation.docid)})${relation.date ? ` (${relation.date})` : ""}`,
      ),
    );
  }

  if (context.citation) lines.push("", "## Citation (ISO 690)", "", "```text", context.citation, "```");

  lines.push(
    "",
    "## Machine access",
    "",
    `- JSON: ${documentUrl(context.key)}`,
    `- YAML: ${documentUrl(context.key, "yaml")}`,
    `- XML: ${documentUrl(context.key, "xml")}`,
    `- Web page: ${context.canonicalUrl}`,
    "",
    "## Provenance",
    "",
  );
  if (context.repositoryUrl) lines.push(`- Source repository: ${context.repositoryUrl}`);
  if (context.indexedAt) lines.push(`- Indexed: ${context.indexedAt}`);
  lines.push("- License: CC-BY, per source repository", "");
  return lines.join("\n");
}
