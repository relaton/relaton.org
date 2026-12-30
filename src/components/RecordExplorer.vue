<template>
  <div class="explorer">
    <div class="search-zone">
      <input
        v-model="query"
        type="search"
        class="search-input"
        placeholder="Search titles or identifiers — try “ISO 9001”, “ITU-T G.989”, “RFC 8446”"
        aria-label="Search the Relaton Index"
        @input="onQueryInput"
        @keyup.enter="searchNow"
      />
      <p v-if="searching" class="search-note" role="status"><LoadingSpinner />Searching…</p>
      <p v-else-if="isSearchCurrent && searchStatus === 'busy'" class="search-note">
        The Relaton API is busy. Retry shortly.
      </p>
      <p v-else-if="isSearchCurrent && searchStatus === 'failed'" class="search-note">
        The Relaton API did not answer. Retry shortly.
      </p>
      <p v-else-if="isSearchCurrent && query.trim() && results.length === 0" class="search-note">
        No documents match “{{ query }}”. Try a looser fragment or an identifier.
      </p>
      <ul v-if="results.length > 0" class="result-list">
        <li v-for="r in results" :key="r.key">
          <button
            type="button"
            class="result-row"
            :class="{ 'result-row--active': r.key === selectedKey }"
            @click="open(r.key)"
          >
            <span class="result-docid">{{ r.docid }}</span>
            <span v-if="r.title" class="result-title">{{ r.title }}</span>
            <span v-if="r.flavor" class="result-flavor">{{ r.flavor }}</span>
            <span v-if="r.year" class="result-year">{{ r.year }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div v-if="selectedKey && !record" class="record-note" role="status" tabindex="-1">
      <p><LoadingSpinner v-if="isInProgress(recordState)" />{{ loadNote(recordState) }}</p>
      <button v-if="canRetry(recordState)" type="button" class="cite-pill" @click="retry($event, retryRecord)">Try again</button>
    </div>

    <div v-if="record" class="record-zone">
      <section class="record-head">
        <h2 class="record-docid">{{ recordDocid }}</h2>
        <p v-for="t in recordTitles" :key="t" class="record-title">{{ t }}</p>
        <dl class="record-meta">
          <div v-for="m in recordMeta" :key="m.label" class="meta-row">
            <dt>{{ m.label }}</dt>
            <dd>{{ m.value }}</dd>
          </div>
          <div v-if="provenance.repositoryUrl" class="meta-row">
            <dt>Source repository</dt>
            <dd>
              <a :href="provenance.repositoryUrl" target="_blank" rel="noopener noreferrer">{{ provenance.repositoryName }}</a>
            </dd>
          </div>
          <div v-if="provenance.indexed" class="meta-row">
            <dt>Indexed</dt>
            <dd>{{ provenance.indexed }}</dd>
          </div>
        </dl>
        <div class="record-links">
          <a
            v-for="link in recordLinks"
            :key="link.url"
            :href="link.url"
            target="_blank"
            rel="noopener noreferrer"
          >{{ link.label }} ↗</a>
          <a :href="permalink">Permalink</a>
          <a :href="`${API}/documents/${encodeURIComponent(selectedKey!)}`" target="_blank" rel="noopener noreferrer">API</a>
        </div>
      </section>

      <section class="cite-bar" aria-label="Citation styles">
        <div class="cite-styles">
          <button
            v-for="s in styles"
            :key="s"
            type="button"
            class="cite-pill"
            :class="{ 'cite-pill--active': s === style }"
            @click="style = s"
          >
            {{ s }}
          </button>
        </div>
        <div class="cite-output" :aria-busy="isInProgress(citationState)">
          <pre v-if="citation" :class="{ 'citation--stale': citationState !== 'ok' }">{{ citation }}</pre>
          <button v-if="citation && citationState === 'ok'" type="button" class="copy-btn" @click="copyCitation">
            {{ copied ? "Copied ✓" : "Copy" }}
          </button>
          <div
            v-if="citationState !== 'ok'"
            class="record-note"
            :class="{ 'record-note--over-citation': citation }"
            role="status"
            tabindex="-1"
          >
            <p><LoadingSpinner v-if="isInProgress(citationState)" />{{ loadNote(citationState) }}</p>
            <button v-if="canRetry(citationState)" type="button" class="cite-pill" @click="retry($event, showCitation)">Try again</button>
          </div>
        </div>
      </section>

      <section v-if="record" class="record-history">
        <div class="history-head">
          <h3>Record story</h3>
          <div class="view-switch">
            <button
              type="button"
              class="cite-pill"
              :class="{ 'cite-pill--active': view === 'timeline' }"
              @click="view = 'timeline'"
            >
              Timeline
            </button>
            <button
              type="button"
              class="cite-pill"
              :class="{ 'cite-pill--active': view === 'graph' }"
              @click="view = 'graph'"
            >
              Graph
            </button>
          </div>
        </div>
        <ol v-if="view === 'timeline' && timeline.length > 0" class="timeline">
          <li v-for="(e, i) in timeline" :key="i" class="timeline-row">
            <span class="timeline-year">{{ e.year ?? "—" }}</span>
            <span class="timeline-type">{{ e.type }}</span>
            <span class="timeline-target">
              <button v-if="e.direction !== 'self'" type="button" class="timeline-link" @click="open(e.key)">
                {{ e.docid || e.key }}
              </button>
              <template v-else>{{ e.docid || e.key }}</template>
              <span v-if="e.title" class="timeline-title">{{ e.title }}</span>
            </span>
          </li>
        </ol>
        <div v-else-if="view === 'timeline' && timelineState !== 'ok'" class="record-note" role="status" tabindex="-1">
          <p><LoadingSpinner v-if="isInProgress(timelineState)" />{{ loadNote(timelineState) }}</p>
          <button v-if="canRetry(timelineState)" type="button" class="cite-pill" @click="retry($event, () => showTimeline(selectedKey!))">
            Try again
          </button>
        </div>
        <p v-else-if="view === 'timeline'" class="history-empty">
          No relation events stored for this document yet.
        </p>
        <RelationGraph v-else :doc-key="selectedKey!" @open="open" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import LoadingSpinner from "./LoadingSpinner.vue";
import RelationGraph from "./RelationGraph.vue";
import { SITE_ORIGIN } from "../lib/catalog";
import { LoadSequence } from "../lib/graph";
import {
  doctypeOf,
  explorerUrl,
  flavorOf,
  indexedDate,
  keyFromPath,
  primaryDocid,
  publishedDate,
  publisherLinks,
  recordPath,
  sourceRepositoryName,
  sourceRepositoryUrl,
  statusOf,
  titleOf,
} from "../lib/record";
import {
  loadCitation,
  loadRecord,
  loadTimeline,
  recordFailureMessage,
  type LoadFailure,
  type TimelineEvent,
} from "../lib/record-load";
import { searchRecords, type SearchHit, type SearchStatus } from "../lib/search";

const API = "https://api.relaton.org/v3";

const styles = ["iso690", "chicago", "apa", "mla", "bibtex", "ris", "csl-json"] as const;

const query = ref("");
const searching = ref(false);
const results = ref<SearchHit[]>([]);
const searchStatus = ref<SearchStatus>("ok");
const searchedQuery = ref("");
const isSearchCurrent = computed(() => searchedQuery.value === query.value.trim());
const selectedKey = ref<string | null>(null);
const record = ref<Record<string, unknown> | null>(null);
const timeline = ref<TimelineEvent[]>([]);
const view = ref<"timeline" | "graph">("timeline");
const style = ref<(typeof styles)[number]>("iso690");
const citation = ref("");
const copied = ref(false);

type LoadState = "loading" | "retrying" | "ok" | LoadFailure;

const recordState = ref<LoadState>("loading");
const timelineState = ref<LoadState>("loading");
const citationState = ref<LoadState>("loading");

let searchTimer: ReturnType<typeof setTimeout> | undefined;
let searchToken = 0;
const recordLoads = new LoadSequence();
const timelineLoads = new LoadSequence();
const citationLoads = new LoadSequence();
let flavorSourcesLoad: Promise<void> | undefined;

interface FlavorSource {
  flavor: string;
  repo: string | null;
  indexed_at: string | null;
}

const flavorSources = ref(new Map<string, FlavorSource>());

function isFailure(state: LoadState): state is LoadFailure {
  return state === "busy" || state === "not-found" || state === "failed";
}

function isInProgress(state: LoadState): boolean {
  return state === "loading" || state === "retrying";
}

function canRetry(state: LoadState): boolean {
  return state === "busy" || state === "failed";
}

function retry(event: MouseEvent, load: () => void) {
  (event.currentTarget as HTMLElement).closest<HTMLElement>(".record-note")?.focus();
  load();
}

function retryRecord() {
  const key = selectedKey.value;
  if (!key) return;
  showRecord(key);
  if (canRetry(timelineState.value)) showTimeline(key);
}

function loadNote(state: LoadState): string {
  if (isFailure(state)) return recordFailureMessage(state);
  return state === "retrying" ? "The Relaton API is busy. Trying again…" : "Loading…";
}

async function searchNow() {
  clearTimeout(searchTimer);
  const token = ++searchToken;
  searchedQuery.value = "";
  if (!query.value.trim()) {
    results.value = [];
    searchStatus.value = "ok";
    searching.value = false;
    return;
  }
  searching.value = true;
  const searched = query.value.trim();
  const outcome = await searchRecords(searched, (url, init) => fetch(url, init));
  if (token !== searchToken) return;
  searchedQuery.value = searched;
  results.value = outcome.hits;
  searchStatus.value = outcome.status;
  searching.value = false;
}

function onQueryInput() {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(searchNow, 300);
  closeRecord();
  syncUrl();
}

function closeRecord() {
  recordLoads.begin();
  timelineLoads.begin();
  citationLoads.begin();
  selectedKey.value = null;
  record.value = null;
  timeline.value = [];
  citation.value = "";
  copied.value = false;
  document.getElementById("record-ssr")?.replaceChildren();
}

async function open(key: string) {
  if (selectedKey.value && selectedKey.value !== key) closeRecord();
  selectedKey.value = key;
  record.value = null;
  citation.value = "";
  syncUrl();
  await Promise.all([showRecord(key), showTimeline(key)]);
}

async function showRecord(key: string) {
  const isCurrent = recordLoads.begin();
  recordState.value = "loading";
  const outcome = await loadRecord(key, {
    fetchFn: (url, init) => fetch(url, init),
    isCurrent,
    onBusy: () => (recordState.value = "retrying"),
  });
  if (!isCurrent()) return;
  recordState.value = outcome.status;
  if (outcome.status !== "ok") return;
  record.value = outcome.value;
  loadFlavorSources();
  document.getElementById("record-ssr")?.replaceChildren();
  syncUrl();
  showCitation();
}

async function showTimeline(key: string) {
  const isCurrent = timelineLoads.begin();
  timeline.value = [];
  timelineState.value = "loading";
  const outcome = await loadTimeline(key, {
    fetchFn: (url, init) => fetch(url, init),
    isCurrent,
    onBusy: () => (timelineState.value = "retrying"),
  });
  if (!isCurrent()) return;
  timelineState.value = outcome.status;
  if (outcome.status === "ok") timeline.value = outcome.value;
}

function loadFlavorSources() {
  flavorSourcesLoad ??= fetch(`${API}/flavors`, { headers: { accept: "application/json" } })
    .then(async (res) => {
      if (!res.ok) throw new Error(`flavors ${res.status}`);
      const body = (await res.json()) as { flavors?: FlavorSource[] };
      flavorSources.value = new Map((body.flavors ?? []).map((entry) => [entry.flavor, entry]));
    })
    .catch(() => {
      flavorSourcesLoad = undefined;
    });
}

async function showCitation() {
  const key = selectedKey.value;
  if (!key || !record.value) return;
  const isCurrent = citationLoads.begin();
  copied.value = false;
  citationState.value = "loading";
  const outcome = await loadCitation(key, style.value, {
    fetchFn: (url, init) => fetch(url, init),
    isCurrent,
    onBusy: () => (citationState.value = "retrying"),
  });
  if (!isCurrent()) return;
  citationState.value = outcome.status;
  citation.value = outcome.status === "ok" ? outcome.value : "";
}

async function copyCitation() {
  if (!citation.value) return;
  try {
    await navigator.clipboard.writeText(citation.value);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  } catch {
    /* clipboard unavailable */
  }
}

function syncUrl() {
  const url = explorerUrl({
    pathname: location.pathname,
    query: query.value,
    selectedKey: selectedKey.value,
    docid: recordDocid.value,
  });
  history.replaceState(null, "", url);
}

watch(style, () => showCitation());

const recordTitles = computed(() => {
  const title = titleOf(record.value);
  return title ? [title] : [];
});

const recordDocid = computed(() => primaryDocid(record.value) ?? selectedKey.value);

const permalink = computed(() => `${SITE_ORIGIN}${recordPath(recordDocid.value ?? "")}`);

const recordMeta = computed(() => {
  const doc = record.value;
  const rows: [string, string | null][] = [
    ["Flavor", flavorOf(doc)],
    ["Type", doctypeOf(doc)],
    ["Status", statusOf(doc)],
    ["Published", publishedDate(doc)],
    ["Corpus key", selectedKey.value],
  ];
  return rows
    .filter((row): row is [string, string] => Boolean(row[1]))
    .map(([label, value]) => ({ label, value }));
});

const recordLinks = computed(() => publisherLinks(record.value));

const provenance = computed(() => {
  const flavor = flavorOf(record.value);
  const source = flavor ? flavorSources.value.get(flavor) : undefined;
  return {
    repositoryUrl: sourceRepositoryUrl(flavor, source?.repo),
    repositoryName: sourceRepositoryName(flavor, source?.repo),
    indexed: indexedDate(source?.indexed_at),
  };
});

onMounted(async () => {
  const params = new URLSearchParams(location.search);
  const key = keyFromPath(location.pathname) ?? params.get("key");
  const q = params.get("q");
  if (q) {
    query.value = q;
    await searchNow();
  }
  if (key) {
    query.value = query.value || key;
    await open(key);
  }
});
</script>

<style scoped>
.explorer {
  display: grid;
  gap: 1.5rem;
}

.search-input {
  width: 100%;
  padding: 0.75rem 1rem;
  font-size: 1rem;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
}
.search-input:focus {
  outline: 2px solid var(--vp-c-brand-1, #1f6cf1);
  outline-offset: -1px;
}

.search-note {
  margin: 0.75rem 0 0;
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
}

.result-list {
  list-style: none;
  margin: 0.75rem 0 0;
  padding: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
}

.result-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.5rem 0.75rem;
  width: 100%;
  padding: 0.6rem 0.9rem;
  border: 0;
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  text-align: left;
  cursor: pointer;
  font: inherit;
}
.result-list li:last-child .result-row {
  border-bottom: 0;
}
.result-row:hover {
  background: var(--vp-c-bg-soft);
}
.result-row--active {
  background: var(--vp-c-bg-soft);
}

.result-docid {
  font-weight: 600;
}
.result-title {
  color: var(--vp-c-text-2);
  flex: 1 1 12rem;
}
.result-flavor,
.result-year {
  font-size: 0.8rem;
  color: var(--vp-c-text-2);
  background: var(--vp-c-bg-mute);
  border-radius: 999px;
  padding: 0.1rem 0.55rem;
}

.record-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
}
.record-note p {
  margin: 0;
}

.record-head {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 1.25rem 1.5rem;
}
.record-docid {
  margin: 0 0 0.35rem;
  font-size: 1.35rem;
}
.record-title {
  margin: 0.15rem 0;
  color: var(--vp-c-text-1);
}
.record-meta {
  margin: 1rem 0 0;
  display: grid;
  gap: 0.3rem;
}
.meta-row {
  display: flex;
  gap: 0.75rem;
}
.meta-row dt {
  min-width: 7rem;
  color: var(--vp-c-text-2);
  font-size: 0.85rem;
}
.meta-row dd {
  margin: 0;
}
.record-links {
  margin-top: 1rem;
  display: flex;
  gap: 1.25rem;
}

.cite-bar {
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  padding: 1rem 1.25rem;
}
.cite-styles {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.cite-pill {
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  border-radius: 999px;
  padding: 0.25rem 0.8rem;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.cite-pill--active {
  background: var(--vp-c-brand-soft, rgba(31, 108, 241, 0.14));
  border-color: var(--vp-c-brand-1, #1f6cf1);
}
.cite-output {
  position: relative;
  margin-top: 0.75rem;
}
.cite-output pre {
  margin: 0;
  padding: 0.9rem;
  background: var(--vp-c-bg-soft);
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.85rem;
}
.cite-output .citation--stale {
  color: var(--vp-c-text-3);
}
.record-note--over-citation {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  padding: 0.25rem 0.7rem;
  background: var(--vp-c-bg);
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
}
.copy-btn {
  position: absolute;
  top: 0.5rem;
  right: 0.5rem;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  border-radius: 6px;
  padding: 0.25rem 0.7rem;
  font: inherit;
  font-size: 0.8rem;
  cursor: pointer;
}

.record-history h3 {
  margin: 0;
  font-size: 1.05rem;
}
.history-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.75rem;
}
.view-switch {
  display: flex;
  gap: 0.4rem;
}
.history-empty {
  margin: 0;
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
}
.timeline {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 0.35rem;
}
.timeline-row {
  display: flex;
  gap: 0.9rem;
  align-items: baseline;
  padding: 0.35rem 0;
  border-bottom: 1px dashed var(--vp-c-divider);
}
.timeline-row:last-child {
  border-bottom: 0;
}
.timeline-year {
  min-width: 3.2rem;
  color: var(--vp-c-text-2);
  font-variant-numeric: tabular-nums;
}
.timeline-type {
  min-width: 9rem;
  font-size: 0.85rem;
  color: var(--vp-c-brand-1, #1f6cf1);
}
.timeline-link {
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
  padding: 0;
}
.timeline-title {
  margin-left: 0.5rem;
  color: var(--vp-c-text-2);
  font-size: 0.85rem;
}
</style>
