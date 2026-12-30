<template>
  <div class="relgraph">
    <p v-if="loading" class="relgraph-note" role="status"><LoadingSpinner />Loading graph…</p>
    <p v-else-if="error" class="relgraph-note">{{ error }}</p>
    <p v-else-if="isEmpty" class="relgraph-note">
      No relations stored for this document yet.
    </p>
    <template v-else>
      <div class="relgraph-scroll">
        <svg
          :viewBox="viewBoxAttribute"
          :width="displaySize.width"
          :style="{ minWidth: `${displaySize.minWidth}px` }"
          class="relgraph-svg"
          role="img"
          aria-label="Relation graph"
        >
          <g v-for="e in edgeViews" :key="e.key">
            <line
              :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2"
              :class="['relgraph-edge', { 'relgraph-edge--dashed': e.dashed }]"
            />
            <text :x="e.mx" :y="e.my" class="relgraph-edge-label">{{ e.label }}</text>
          </g>
          <g
            v-for="n in nodeViews"
            :key="n.key"
            :class="{ 'relgraph-node--clickable': n.clickable }"
            @click="n.clickable && $emit('open', n.key)"
          >
            <circle :cx="n.x" :cy="n.y" :r="dotRadius(n.root)" :class="['relgraph-dot', { 'relgraph-dot--root': n.root, 'relgraph-dot--external': n.external }]" />
            <text :x="n.x" :y="labelY(n)" :text-anchor="n.anchor" :class="['relgraph-label', { 'relgraph-label--root': n.root }]">
              {{ n.label }}
            </text>
            <text v-if="n.sublabel" :x="n.x" :y="sublabelY(n)" :text-anchor="n.anchor" class="relgraph-sublabel">
              {{ n.sublabel }}
            </text>
          </g>
        </svg>
      </div>
      <p class="relgraph-note relgraph-note--legend">
        {{ nodes.length }} related documents · {{ externals.length }} external references<template v-if="nodes.length > 0">
        · click a node to open it</template>
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import LoadingSpinner from "./LoadingSpinner.vue";
import {
  LoadSequence,
  estimateLabelWidth,
  fetchRelationGraph,
  graphDisplaySize,
  graphFailureMessage,
  graphViewBox,
  isGraphEmpty,
  edgePairKey,
  mergeEdges,
  type GraphEdge,
  type GraphNode,
  type LabelBox,
  type TextAnchor,
} from "../lib/graph";

const props = defineProps<{ docKey: string; depth?: number }>();
const emit = defineEmits<{ open: [key: string] }>();

const loading = ref(false);
const error = ref("");
const nodes = ref<GraphNode[]>([]);
const edges = ref<GraphEdge[]>([]);
const externals = ref<string[]>([]);
const loads = new LoadSequence();

const isEmpty = computed(() =>
  isGraphEmpty({ nodes: nodes.value, edges: edges.value, externals: externals.value }),
);

const W = 640;
const CX = W / 2;
const CY = 170;
const RX = 235;
const RY = 118;
const VIEW_PADDING = 12;
const NODE_LABEL_LENGTH = 28;
const EDGE_LABEL_LENGTH = 28;
const LABEL_FONT_SIZE = 10.5;
const ROOT_LABEL_FONT_SIZE = 11.5;
const ROOT_LABEL_WIDTH_FACTOR = 1.08;
const SUBLABEL_FONT_SIZE = 9.5;
const EDGE_LABEL_FONT_SIZE = 9;
const MIN_DISPLAY_SCALE = 0.75;

const rootPos = { x: CX, y: CY };

type NodePlacement = { x: number; y: number; root: boolean };

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function dotRadius(isRoot: boolean): number {
  return isRoot ? 9 : 6;
}

function labelY(placement: NodePlacement): number {
  return placement.y + (placement.root ? 22 : 18);
}

function sublabelY(placement: NodePlacement): number {
  return placement.y + (placement.root ? 36 : 31);
}

const positions = computed(() => {
  const map = new Map<string, { x: number; y: number; anchor: TextAnchor }>();
  const regular = nodes.value;
  const ext = externals.value;
  const total = regular.length + ext.length;
  regular.forEach((n, i) => {
    const angle = (2 * Math.PI * i) / Math.max(total, 1) - Math.PI / 2;
    const x = CX + RX * Math.cos(angle);
    const y = CY + RY * Math.sin(angle);
    map.set(n.key, { x, y, anchor: x < CX - 20 ? "end" : x > CX + 20 ? "start" : "middle" });
  });
  ext.forEach((k, i) => {
    const angle = (2 * Math.PI * (regular.length + i)) / Math.max(total, 1) - Math.PI / 2;
    const x = CX + (RX + 42) * Math.cos(angle);
    const y = CY + (RY + 28) * Math.sin(angle);
    map.set(k, { x, y, anchor: x < CX - 20 ? "end" : x > CX + 20 ? "start" : "middle" });
  });
  map.set(props.docKey, { x: rootPos.x, y: rootPos.y, anchor: "middle" });
  return map;
});

const nodeViews = computed(() => {
  const views = [
    {
      key: props.docKey,
      x: rootPos.x,
      y: rootPos.y,
      anchor: "middle" as TextAnchor,
      root: true,
      external: false,
      clickable: false,
      label: truncate(props.docKey, NODE_LABEL_LENGTH),
      sublabel: null as string | null,
    },
  ];
  for (const n of nodes.value) {
    const p = positions.value.get(n.key)!;
    views.push({
      key: n.key,
      x: p.x,
      y: p.y,
      anchor: p.anchor,
      root: false,
      external: false,
      clickable: true,
      label: truncate(n.docid || n.key, NODE_LABEL_LENGTH),
      sublabel: n.year ? String(n.year) : null,
    });
  }
  for (const k of externals.value) {
    const p = positions.value.get(k)!;
    views.push({
      key: k,
      x: p.x,
      y: p.y,
      anchor: p.anchor,
      root: false,
      external: true,
      clickable: false,
      label: truncate(k, NODE_LABEL_LENGTH),
      sublabel: null,
    });
  }
  return views;
});

const edgeViews = computed(() => {
  const out: {
    key: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    mx: number;
    my: number;
    label: string;
    dashed: boolean;
  }[] = [];
  for (const edge of mergeEdges(edges.value, props.docKey)) {
    const source = positions.value.get(edge.from);
    const target = positions.value.get(edge.to);
    if (!source || !target) continue;
    out.push({
      key: edgePairKey(edge.from, edge.to),
      x1: source.x,
      y1: source.y,
      x2: target.x,
      y2: target.y,
      mx: (source.x + target.x) / 2,
      my: (source.y + target.y) / 2 - 3,
      label: truncate(edge.label, EDGE_LABEL_LENGTH),
      dashed: externals.value.includes(edge.to) || externals.value.includes(edge.from),
    });
  }
  return out;
});

const viewBox = computed(() => {
  const boxes: LabelBox[] = [];
  for (const n of nodeViews.value) {
    const radius = dotRadius(n.root);
    boxes.push({ x: n.x, y: n.y + radius, width: 2 * radius, height: 2 * radius, anchor: "middle" });
    const fontSize = n.root ? ROOT_LABEL_FONT_SIZE : LABEL_FONT_SIZE;
    const widthFactor = n.root ? ROOT_LABEL_WIDTH_FACTOR : 1;
    boxes.push({
      x: n.x,
      y: labelY(n),
      width: estimateLabelWidth(n.label, fontSize) * widthFactor,
      height: fontSize,
      anchor: n.anchor,
    });
    if (n.sublabel) {
      boxes.push({
        x: n.x,
        y: sublabelY(n),
        width: estimateLabelWidth(n.sublabel, SUBLABEL_FONT_SIZE),
        height: SUBLABEL_FONT_SIZE,
        anchor: n.anchor,
      });
    }
  }
  for (const e of edgeViews.value) {
    boxes.push({
      x: e.mx,
      y: e.my,
      width: estimateLabelWidth(e.label, EDGE_LABEL_FONT_SIZE),
      height: EDGE_LABEL_FONT_SIZE,
      anchor: "middle",
    });
  }
  return graphViewBox(boxes, VIEW_PADDING);
});

const viewBoxAttribute = computed(() => {
  const box = viewBox.value;
  return `${box.x} ${box.y} ${box.width} ${box.height}`;
});

const displaySize = computed(() => graphDisplaySize(viewBox.value, MIN_DISPLAY_SCALE));

async function load(key: string) {
  const isCurrent = loads.begin();
  loading.value = true;
  error.value = "";
  nodes.value = [];
  edges.value = [];
  externals.value = [];
  const outcome = await fetchRelationGraph(key, props.depth ?? 1, (url, init) => fetch(url, init));
  if (!isCurrent()) return;
  if (outcome.status === "ok") {
    nodes.value = outcome.graph.nodes;
    edges.value = outcome.graph.edges;
    externals.value = outcome.graph.externals;
  } else {
    error.value = graphFailureMessage(outcome.status);
  }
  loading.value = false;
}

watch(() => props.docKey, (k) => k && load(k), { immediate: true });
</script>

<style scoped>
.relgraph-scroll {
  overflow-x: auto;
  contain: inline-size;
}
.relgraph-svg {
  display: block;
  max-width: 100%;
  height: auto;
  margin: 0 auto;
}
.relgraph-note {
  color: var(--vp-c-text-2);
  font-size: 0.9rem;
}
.relgraph-note--legend {
  margin-top: 0.25rem;
}
.relgraph-edge {
  stroke: var(--vp-c-divider);
  stroke-width: 1.2;
}
.relgraph-edge--dashed {
  stroke-dasharray: 4 3;
}
.relgraph-edge-label {
  fill: var(--vp-c-text-2);
  font-size: 9px;
  text-anchor: middle;
  paint-order: stroke;
  stroke: var(--vp-c-bg);
  stroke-width: 3px;
}
.relgraph-dot {
  fill: var(--vp-c-bg);
  stroke: var(--vp-c-brand-1, #1f6cf1);
  stroke-width: 1.6;
}
.relgraph-dot--root {
  fill: var(--vp-c-brand-1, #1f6cf1);
  stroke: var(--vp-c-brand-1, #1f6cf1);
}
.relgraph-dot--external {
  stroke-dasharray: 2 2;
  stroke: var(--vp-c-text-2);
}
.relgraph-node--clickable {
  cursor: pointer;
}
.relgraph-node--clickable:hover .relgraph-dot {
  stroke-width: 2.6;
}
.relgraph-label {
  fill: var(--vp-c-text-1);
  font-size: 10.5px;
}
.relgraph-label--root {
  font-weight: 600;
  font-size: 11.5px;
}
.relgraph-sublabel {
  fill: var(--vp-c-text-2);
  font-size: 9.5px;
}
</style>
