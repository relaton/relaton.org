import { ref, watch } from "vue";
import { apiDocumentsBase } from "../data/api";
import { LoadSequence } from "./graph";

const REQUEST_TIMEOUT_MS = 30000;

export type DocumentFormat = "json" | "xml" | "yaml";

export interface LoadedDocument {
  text: string;
  format: DocumentFormat;
  url: string;
}

type DocumentFetch = (url: string, init?: RequestInit) => Promise<Response>;

export function documentFormatUrl(key: string, format: DocumentFormat): string {
  return `${apiDocumentsBase}/${encodeURIComponent(key)}?format=${format}`;
}

function statusMessage(response: Response): string {
  if (response.status === 404) return "No bibliographic data found for this key.";
  if (response.status === 406) return "No XML serialization is stored for this document — try JSON or YAML.";
  return `Server returned ${response.status} ${response.statusText}.`;
}

function failureMessage(failure: unknown): string {
  if (failure instanceof DOMException && failure.name === "AbortError") {
    return "Request timed out. Please try again.";
  }
  if (failure instanceof TypeError) return `Network error: ${failure.message}`;
  return failure instanceof Error ? failure.message : "Unknown error.";
}

async function fetchWithTimeout(fetchFn: DocumentFetch, url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetchFn(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function useApiDemo(fetchFn: DocumentFetch) {
  const reference = ref("");
  const format = ref<DocumentFormat>("json");
  const loading = ref(false);
  const error = ref("");
  const loadedDocument = ref<LoadedDocument | null>(null);
  const loads = new LoadSequence();
  let requestedKey = "";

  async function loadRequestedDocument(): Promise<void> {
    const isCurrent = loads.begin();
    const requestedFormat = format.value;
    const url = documentFormatUrl(requestedKey, requestedFormat);
    loading.value = true;
    error.value = "";

    try {
      const response = await fetchWithTimeout(fetchFn, url);
      if (!isCurrent()) return;
      if (!response.ok) {
        loadedDocument.value = null;
        error.value = statusMessage(response);
        return;
      }
      const body = await response.text();
      if (!isCurrent()) return;
      const text = requestedFormat === "json" ? JSON.stringify(JSON.parse(body), null, 2) : body;
      loadedDocument.value = { text, format: requestedFormat, url };
    } catch (failure: unknown) {
      if (!isCurrent()) return;
      console.error("API fetch error:", failure);
      loadedDocument.value = null;
      error.value = failureMessage(failure);
    } finally {
      if (isCurrent()) loading.value = false;
    }
  }

  async function fetchDocument(): Promise<void> {
    const key = reference.value.trim();
    if (!key) return;
    requestedKey = key;
    await loadRequestedDocument();
  }

  watch(format, () => {
    if (requestedKey) void loadRequestedDocument();
  });

  return { reference, format, loading, error, loadedDocument, fetchDocument };
}
