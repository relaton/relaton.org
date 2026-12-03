export const API_ORIGIN = "https://api.relaton.org";

export type ApiFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type ApiResult<T> =
  | { kind: "ok"; body: T }
  | { kind: "not-found" }
  | { kind: "unavailable"; status: number | null };

const LOGGED_BODY_LENGTH = 300;

export interface FlavorEntry {
  flavor: string;
  repo: string | null;
  indexed_at: string | null;
  doc_count: number | null;
}

export interface KeyPage {
  keys: string[];
  next_cursor: string | null;
  total: number;
}

export function documentUrl(key: string, format?: "yaml" | "xml"): string {
  const url = `${API_ORIGIN}/v3/documents/${encodeURIComponent(key)}`;
  return format ? `${url}?format=${format}` : url;
}

async function logFailedResponse(url: string, response: Response): Promise<void> {
  const body = await response.text().catch(() => "");
  console.error(JSON.stringify({ event: "api_error", url, status: response.status, body: body.slice(0, LOGGED_BODY_LENGTH) }));
}

function logFailedRequest(url: string, error: unknown): void {
  console.error(JSON.stringify({ event: "api_error", url, status: null, error: String(error) }));
}

async function getJson<T>(api: ApiFetch, url: string): Promise<ApiResult<T>> {
  let response: Response;
  try {
    response = await api(url, { headers: { accept: "application/json" } });
  } catch (error) {
    logFailedRequest(url, error);
    return { kind: "unavailable", status: null };
  }
  if (response.status === 404) return { kind: "not-found" };
  if (!response.ok) {
    await logFailedResponse(url, response);
    return { kind: "unavailable", status: response.status };
  }
  try {
    return { kind: "ok", body: (await response.json()) as T };
  } catch (error) {
    logFailedRequest(url, error);
    return { kind: "unavailable", status: response.status };
  }
}

export function fetchDocument(api: ApiFetch, key: string): Promise<ApiResult<Record<string, unknown>>> {
  return getJson(api, documentUrl(key));
}

export async function fetchFlavors(api: ApiFetch): Promise<ApiResult<FlavorEntry[]>> {
  const result = await getJson<{ flavors?: FlavorEntry[] }>(api, `${API_ORIGIN}/v3/flavors`);
  return result.kind === "ok" ? { kind: "ok", body: result.body.flavors ?? [] } : result;
}

export function fetchKeyPage(
  api: ApiFetch,
  flavor: string,
  limit: number,
  cursor: string | null,
): Promise<ApiResult<KeyPage>> {
  const query = new URLSearchParams({ flavor, limit: String(limit) });
  if (cursor) query.set("cursor", cursor);
  return getJson(api, `${API_ORIGIN}/v3/documents/keys?${query}`);
}

export async function fetchCitation(api: ApiFetch, key: string, style: string): Promise<string | null> {
  const url = `${API_ORIGIN}/v3/cite`;
  try {
    const response = await api(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ key, style }),
    });
    if (!response.ok) {
      await logFailedResponse(url, response);
      return null;
    }
    const body = (await response.json()) as { citation?: unknown };
    return typeof body.citation === "string" && body.citation ? body.citation : null;
  } catch (error) {
    logFailedRequest(url, error);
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
