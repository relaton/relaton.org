export const SEARCH_API = "https://api.relaton.org/v3";
export const SEARCH_LIMIT = 10;

export interface SearchHit {
  key: string;
  docid: string;
  title: string | null;
  flavor: string;
  year: number | null;
}

export type SearchStatus = "ok" | "busy" | "failed";

export interface SearchOutcome {
  status: SearchStatus;
  hits: SearchHit[];
}

export type SearchFetch = (url: string, init?: RequestInit) => Promise<Response>;

interface RawHit {
  key?: unknown;
  docid?: unknown;
  title?: unknown;
  flavor?: unknown;
  year?: unknown;
}

type LaneResult = { hits: SearchHit[] } | { failure: Exclude<SearchStatus, "ok"> };

const HAS_DIGIT = /\d/;

function toHit(raw: RawHit): SearchHit | null {
  if (typeof raw.key !== "string" || !raw.key) return null;
  return {
    key: raw.key,
    docid: typeof raw.docid === "string" && raw.docid ? raw.docid : raw.key,
    title: typeof raw.title === "string" ? raw.title : null,
    flavor: typeof raw.flavor === "string" ? raw.flavor : "",
    year: typeof raw.year === "number" ? raw.year : null,
  };
}

function hitsOf(list: unknown): SearchHit[] {
  if (!Array.isArray(list)) return [];
  return list.map((raw) => toHit(raw as RawHit)).filter((hit): hit is SearchHit => hit !== null);
}

async function fetchLane(
  fetchFn: SearchFetch,
  path: string,
  query: string,
  pickHits: (body: Record<string, unknown>) => SearchHit[],
): Promise<LaneResult> {
  try {
    const response = await fetchFn(`${SEARCH_API}${path}?q=${encodeURIComponent(query)}&limit=${SEARCH_LIMIT}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return { failure: response.status === 503 ? "busy" : "failed" };
    return { hits: pickHits((await response.json()) as Record<string, unknown>) };
  } catch {
    return { failure: "failed" };
  }
}

function resolveLane(fetchFn: SearchFetch, query: string): Promise<LaneResult> {
  return fetchLane(fetchFn, "/resolve", query, (body) => hitsOf(body.candidates));
}

function documentsLane(fetchFn: SearchFetch, query: string): Promise<LaneResult> {
  return fetchLane(fetchFn, "/documents", query, (body) => [...hitsOf(body.items), ...hitsOf(body.fuzzy_hits)]);
}

function addUnique(hits: SearchHit[], extra: SearchHit[]): void {
  const seen = new Set(hits.map((hit) => hit.key));
  for (const hit of extra) {
    if (hits.length >= SEARCH_LIMIT) return;
    if (seen.has(hit.key)) continue;
    seen.add(hit.key);
    hits.push(hit);
  }
}

export async function searchRecords(query: string, fetchFn: SearchFetch): Promise<SearchOutcome> {
  const trimmed = query.trim();
  if (!trimmed) return { status: "ok", hits: [] };

  const hits: SearchHit[] = [];
  const failures: Exclude<SearchStatus, "ok">[] = [];
  const collect = (lane: LaneResult) => {
    if ("failure" in lane) failures.push(lane.failure);
    else addUnique(hits, lane.hits);
  };

  if (HAS_DIGIT.test(trimmed)) collect(await resolveLane(fetchFn, trimmed));
  if (hits.length < SEARCH_LIMIT) collect(await documentsLane(fetchFn, trimmed));

  if (hits.length > 0 || failures.length === 0) return { status: "ok", hits };
  return { status: failures.includes("busy") ? "busy" : "failed", hits };
}
