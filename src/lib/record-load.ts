import { graphFailureMessage } from "./graph";

const RECORD_API = "https://api.relaton.org/v3";
const BUSY_STATUS = 503;
const NOT_FOUND_STATUS = 404;
const NOT_FOUND_MESSAGE = "The Relaton Index does not have this document.";

export const BUSY_RETRY_DELAYS_MS = [1000, 3000, 8000];

export type LoadFailure = "busy" | "not-found" | "failed";

export type LoadOutcome<T> = { status: "ok"; value: T } | { status: LoadFailure };

export interface LoadOptions {
  fetchFn: (url: string, init?: RequestInit) => Promise<Response>;
  isCurrent: () => boolean;
  wait?: (delay: number) => Promise<void>;
  onBusy?: () => void;
}

export interface TimelineEvent {
  type: string;
  direction: string;
  key: string;
  docid: string | null;
  year: number | null;
  title: string | null;
}

function waitFor(delay: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, delay));
}

async function fetchWithBusyRetry(url: string, init: RequestInit, options: LoadOptions): Promise<Response> {
  const { fetchFn, isCurrent, wait = waitFor, onBusy } = options;
  let response = await fetchFn(url, init);
  for (const delay of BUSY_RETRY_DELAYS_MS) {
    if (response.status !== BUSY_STATUS || !isCurrent()) return response;
    onBusy?.();
    await wait(delay);
    if (!isCurrent()) return response;
    response = await fetchFn(url, init);
  }
  return response;
}

function failureOf(httpStatus: number): LoadFailure {
  if (httpStatus === BUSY_STATUS) return "busy";
  return httpStatus === NOT_FOUND_STATUS ? "not-found" : "failed";
}

async function loadJson<T>(url: string, init: RequestInit, options: LoadOptions): Promise<LoadOutcome<T>> {
  try {
    const response = await fetchWithBusyRetry(url, init, options);
    if (!response.ok) return { status: failureOf(response.status) };
    return { status: "ok", value: (await response.json()) as T };
  } catch {
    return { status: "failed" };
  }
}

function documentUrl(key: string): string {
  return `${RECORD_API}/documents/${encodeURIComponent(key)}`;
}

export function loadRecord(key: string, options: LoadOptions): Promise<LoadOutcome<Record<string, unknown>>> {
  return loadJson(documentUrl(key), { headers: { accept: "application/json" } }, options);
}

export async function loadTimeline(key: string, options: LoadOptions): Promise<LoadOutcome<TimelineEvent[]>> {
  const outcome = await loadJson<{ events?: TimelineEvent[] }>(
    `${documentUrl(key)}/timeline`,
    { headers: { accept: "application/json" } },
    options,
  );
  return outcome.status === "ok" ? { status: "ok", value: outcome.value.events ?? [] } : outcome;
}

export async function loadCitation(key: string, style: string, options: LoadOptions): Promise<LoadOutcome<string>> {
  const outcome = await loadJson<{ citation?: string }>(
    `${RECORD_API}/cite`,
    {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ key, style }),
    },
    options,
  );
  if (outcome.status !== "ok") return outcome;
  return outcome.value.citation ? { status: "ok", value: outcome.value.citation } : { status: "failed" };
}

export function recordFailureMessage(failure: LoadFailure): string {
  return failure === "not-found" ? NOT_FOUND_MESSAGE : graphFailureMessage(failure);
}
