export type RecordDocument = Record<string, unknown>;

export interface PublisherLink {
  label: string;
  url: string;
}

export interface RelationSummary {
  type: string;
  docid: string;
  date: string | null;
}

const SOURCE_LABELS: Record<string, string> = {
  src: "Publisher page",
  obp: "Online browsing platform",
  rss: "RSS",
  pdf: "PDF",
  doi: "DOI",
};

function asRecord(value: unknown): RecordDocument | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as RecordDocument) : null;
}

function asList(value: unknown): RecordDocument[] {
  if (!Array.isArray(value)) return [];
  return value.map(asRecord).filter((entry): entry is RecordDocument => entry !== null);
}

function contentOf(value: unknown): string | null {
  if (typeof value === "string") return value || null;
  if (Array.isArray(value)) return contentOf(value[0]);
  const entry = asRecord(value);
  if (entry && "content" in entry) return contentOf(entry.content);
  return null;
}

function preferEnglish(entries: RecordDocument[]): RecordDocument[] {
  const english = entries.filter((entry) => {
    const language = entry.language;
    return language === "en" || (Array.isArray(language) && language.includes("en"));
  });
  return [...english, ...entries.filter((entry) => !english.includes(entry))];
}

export function primaryDocid(doc: unknown): string | null {
  const docids = asList(asRecord(doc)?.docidentifier);
  const primary = docids.find((entry) => entry.primary === true) ?? docids[0];
  return primary ? contentOf(primary.content) : null;
}

export function titleOf(doc: unknown): string | null {
  const titles = preferEnglish(asList(asRecord(doc)?.title));
  const main = titles.find((entry) => entry.type === "main") ?? titles[0];
  return main ? contentOf(main.content) : null;
}

export function publishedDate(doc: unknown): string | null {
  const dates = asList(asRecord(doc)?.date);
  const published = dates.find((entry) => entry.type === "published") ?? dates.find((entry) => entry.type === "issued");
  if (!published) return null;
  return contentOf(published.at) ?? contentOf(published.on) ?? contentOf(published.value);
}

export function flavorOf(doc: unknown): string | null {
  const ext = asRecord(asRecord(doc)?.ext);
  return contentOf(ext?.flavor);
}

export function doctypeOf(doc: unknown): string | null {
  const ext = asRecord(asRecord(doc)?.ext);
  return contentOf(ext?.doctype);
}

export function statusOf(doc: unknown): string | null {
  const status = asRecord(doc)?.status;
  if (typeof status === "string") return status || null;
  const entry = asRecord(status);
  if (!entry) return null;
  const stage = contentOf(entry.stage);
  if (!stage) return null;
  const substage = contentOf(entry.substage);
  return substage ? `${stage}.${substage}` : stage;
}

export function publisherLinks(doc: unknown): PublisherLink[] {
  return asList(asRecord(doc)?.source)
    .map((entry) => {
      const url = contentOf(entry.content);
      const type = typeof entry.type === "string" ? entry.type : "";
      return { label: SOURCE_LABELS[type] ?? "Source", url };
    })
    .filter((link): link is PublisherLink => typeof link.url === "string" && /^https?:\/\//.test(link.url));
}

export function publisherName(doc: unknown): string | null {
  const publisher = asList(asRecord(doc)?.contributor).find((contributor) =>
    asList(contributor.role).some((role) => role.type === "publisher"),
  );
  const organization = asRecord(publisher?.organization);
  return organization ? contentOf(organization.name) : null;
}

export function abstractOf(doc: unknown): string | null {
  const abstract = preferEnglish(asList(asRecord(doc)?.abstract))[0];
  return abstract ? contentOf(abstract.content) : null;
}

export function languagesOf(doc: unknown): string[] {
  const language = asRecord(doc)?.language;
  return Array.isArray(language) ? language.filter((entry): entry is string => typeof entry === "string") : [];
}

export function relationsOf(doc: unknown): RelationSummary[] {
  return asList(asRecord(doc)?.relation)
    .map((relation) => {
      const bibitem = asRecord(relation.bibitem);
      const docid = primaryDocid(bibitem) ?? contentOf(asRecord(bibitem?.formattedref)?.content);
      return {
        type: typeof relation.type === "string" ? relation.type : "related",
        docid,
        date: publishedDate(bibitem),
      };
    })
    .filter((relation): relation is RelationSummary => typeof relation.docid === "string");
}

export function recordPath(key: string): string {
  return `/records/${encodeURIComponent(key)}/`;
}

export function keyFromPath(pathname: string): string | null {
  const match = /^\/records\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]) || null;
  } catch {
    return null;
  }
}

export interface ExplorerState {
  pathname: string;
  query: string;
  selectedKey: string | null;
  docid: string | null;
}

export function explorerUrl({ pathname, query, selectedKey, docid }: ExplorerState): string {
  const isRecordPath = keyFromPath(pathname) !== null;
  if (isRecordPath && selectedKey) return recordPath(docid ?? selectedKey);
  const params = new URLSearchParams();
  const trimmed = query.trim();
  if (trimmed) params.set("q", trimmed);
  if (selectedKey) params.set("key", selectedKey);
  const search = params.toString();
  const base = isRecordPath ? "/records/" : pathname;
  return search ? `${base}?${search}` : base;
}

const REPOSITORY_NAME = /^[\w.-]+\/[\w.-]+$/;
const FLAVOR_NAME = /^[\w-]+$/;
const INDEX_DATE = /^(\d{4}-\d{2}-\d{2})(?:T|$)/;

export function sourceRepositoryName(flavor: string | null, repo: string | null | undefined): string | null {
  if (repo && REPOSITORY_NAME.test(repo)) return repo;
  return flavor && FLAVOR_NAME.test(flavor) ? `relaton/relaton-data-${flavor}` : null;
}

export function sourceRepositoryUrl(flavor: string | null, repo: string | null | undefined): string | null {
  const name = sourceRepositoryName(flavor, repo);
  return name ? `https://github.com/${name}` : null;
}

export function indexedDate(indexedAt: string | null | undefined): string | null {
  return indexedAt?.match(INDEX_DATE)?.[1] ?? null;
}
