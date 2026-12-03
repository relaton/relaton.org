export const API_ORIGIN = "https://api.relaton.org";

export type ApiFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type ApiResult<T> = { kind: "ok"; body: T } | { kind: "not-found" } | { kind: "unavailable" };

export interface FlavorEntry {
  flavor: string;
  repo: string | null;
  indexed_at: string | null;
  doc_count: number | null;
}

export interface ManifestEntry {
  key?: string;
  metadata?: { docid?: string };
}

export function documentUrl(key: string, format?: "yaml" | "xml"): string {
  const url = `${API_ORIGIN}/v3/documents/${encodeURIComponent(key)}`;
  return format ? `${url}?format=${format}` : url;
}

async function readJson<T>(response: Response): Promise<ApiResult<T>> {
  if (response.status === 404) return { kind: "not-found" };
  if (!response.ok) return { kind: "unavailable" };
  try {
    return { kind: "ok", body: (await response.json()) as T };
  } catch {
    return { kind: "unavailable" };
  }
}

async function getJson<T>(api: ApiFetch, url: string): Promise<ApiResult<T>> {
  try {
    return await readJson<T>(await api(url, { headers: { accept: "application/json" } }));
  } catch {
    return { kind: "unavailable" };
  }
}

export function fetchDocument(api: ApiFetch, key: string): Promise<ApiResult<Record<string, unknown>>> {
  return getJson(api, documentUrl(key));
}

export async function fetchFlavors(api: ApiFetch): Promise<ApiResult<FlavorEntry[]>> {
  const result = await getJson<{ flavors?: FlavorEntry[] }>(api, `${API_ORIGIN}/v3/flavors`);
  return result.kind === "ok" ? { kind: "ok", body: result.body.flavors ?? [] } : result;
}

export async function fetchManifest(api: ApiFetch, flavor: string): Promise<ApiResult<ManifestEntry[]>> {
  const result = await getJson<{ entries?: ManifestEntry[] }>(
    api,
    `${API_ORIGIN}/collections/${encodeURIComponent(flavor)}/manifest`,
  );
  return result.kind === "ok" ? { kind: "ok", body: result.body.entries ?? [] } : result;
}

export async function fetchCitation(api: ApiFetch, key: string, style: string): Promise<string | null> {
  try {
    const response = await api(`${API_ORIGIN}/v3/cite`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ key, style }),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { citation?: unknown };
    return typeof body.citation === "string" && body.citation ? body.citation : null;
  } catch {
    return null;
  }
}

export async function findFlavor(api: ApiFetch, flavor: string | null): Promise<FlavorEntry | null> {
  if (!flavor) return null;
  const flavors = await fetchFlavors(api);
  return flavors.kind === "ok" ? flavors.body.find((entry) => entry.flavor === flavor) ?? null : null;
}

export function repositoryUrl(flavor: string | null, entry: FlavorEntry | null): string | null {
  const repo = entry?.repo ?? (flavor ? `relaton/relaton-data-${flavor}` : null);
  return repo ? `https://github.com/${repo}` : null;
}
