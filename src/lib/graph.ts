export const GRAPH_API = "https://api.relaton.org/v3";

export interface GraphNode {
  key: string;
  docid?: string;
  title?: string | null;
  year?: number | null;
}

export interface GraphEdge {
  from: string;
  type: string;
  to: string;
}

export interface RelationGraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  externals: string[];
}

export type GraphStatus = "ok" | "busy" | "failed";

export interface GraphOutcome {
  status: GraphStatus;
  graph: RelationGraphData;
}

export type GraphFetch = (url: string, init?: RequestInit) => Promise<Response>;

const BUSY_MESSAGE = "The Relaton API is busy. Retry shortly.";
const NO_ANSWER_MESSAGE = "The Relaton API did not answer. Retry shortly.";

function emptyGraph(): RelationGraphData {
  return { nodes: [], edges: [], externals: [] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function arrayOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toNode(raw: unknown): GraphNode | null {
  if (!isRecord(raw) || typeof raw.key !== "string" || !raw.key) return null;
  return {
    key: raw.key,
    docid: typeof raw.docid === "string" ? raw.docid : undefined,
    title: typeof raw.title === "string" ? raw.title : null,
    year: typeof raw.year === "number" ? raw.year : null,
  };
}

function toEdge(raw: unknown): GraphEdge | null {
  if (!isRecord(raw)) return null;
  const { from, type, to } = raw;
  if (typeof from !== "string" || typeof type !== "string" || typeof to !== "string") return null;
  return { from, type, to };
}

function graphFromBody(body: unknown, rootKey: string): RelationGraphData {
  if (!isRecord(body)) return emptyGraph();
  return {
    nodes: arrayOf(body.nodes)
      .map(toNode)
      .filter((node): node is GraphNode => node !== null && node.key !== rootKey),
    edges: arrayOf(body.edges)
      .map(toEdge)
      .filter((edge): edge is GraphEdge => edge !== null),
    externals: arrayOf(body.external).filter((key): key is string => typeof key === "string" && key !== ""),
  };
}

export async function fetchRelationGraph(key: string, depth: number, fetchFn: GraphFetch): Promise<GraphOutcome> {
  try {
    const response = await fetchFn(`${GRAPH_API}/documents/${encodeURIComponent(key)}/graph?depth=${depth}`, {
      headers: { accept: "application/json" },
    });
    if (!response.ok) return { status: response.status === 503 ? "busy" : "failed", graph: emptyGraph() };
    return { status: "ok", graph: graphFromBody(await response.json(), key) };
  } catch {
    return { status: "failed", graph: emptyGraph() };
  }
}

export function isGraphEmpty(graph: RelationGraphData): boolean {
  return graph.nodes.length === 0 && graph.externals.length === 0 && graph.edges.length === 0;
}

export function graphFailureMessage(status: Exclude<GraphStatus, "ok">): string {
  return status === "busy" ? BUSY_MESSAGE : NO_ANSWER_MESSAGE;
}

export interface MergedEdge {
  from: string;
  to: string;
  types: string[];
  label: string;
}

const EDGE_TYPE_SEPARATOR = " · ";

export function edgePairKey(first: string, second: string): string {
  return first < second ? `${first}\u0000${second}` : `${second}\u0000${first}`;
}

function preferredSource(group: GraphEdge[], rootKey: string): string {
  return group.some((edge) => edge.from === rootKey) ? rootKey : group[0].from;
}

export function mergeEdges(edges: GraphEdge[], rootKey: string): MergedEdge[] {
  const groups = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    const key = edgePairKey(edge.from, edge.to);
    groups.set(key, [...(groups.get(key) ?? []), edge]);
  }
  return [...groups.values()].map((group) => {
    const source = preferredSource(group, rootKey);
    const sourceEdges = group.filter((edge) => edge.from === source);
    const types = [...new Set(sourceEdges.map((edge) => edge.type))];
    return { from: source, to: sourceEdges[0].to, types, label: types.join(EDGE_TYPE_SEPARATOR) };
  });
}

export type TextAnchor = "start" | "middle" | "end";

export interface LabelBox {
  x: number;
  y: number;
  width: number;
  height: number;
  anchor: TextAnchor;
}

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

const CHARACTER_WIDTH_RATIO = 0.6;
const DESCENDER_RATIO = 0.3;

export function estimateLabelWidth(text: string, fontSize: number): number {
  return text.length * fontSize * CHARACTER_WIDTH_RATIO;
}

function leftEdge(box: LabelBox): number {
  if (box.anchor === "start") return box.x;
  if (box.anchor === "end") return box.x - box.width;
  return box.x - box.width / 2;
}

export function graphViewBox(boxes: LabelBox[], padding: number): ViewBox {
  if (boxes.length === 0) return { x: -padding, y: -padding, width: 2 * padding, height: 2 * padding };
  const lefts = boxes.map(leftEdge);
  const rights = boxes.map((box, index) => lefts[index] + box.width);
  const tops = boxes.map((box) => box.y - box.height);
  const bottoms = boxes.map((box) => box.y + box.height * DESCENDER_RATIO);
  const minX = Math.min(...lefts);
  const minY = Math.min(...tops);
  return {
    x: minX - padding,
    y: minY - padding,
    width: Math.max(...rights) - minX + 2 * padding,
    height: Math.max(...bottoms) - minY + 2 * padding,
  };
}

export interface DisplaySize {
  width: number;
  minWidth: number;
}

export function graphDisplaySize(box: ViewBox, minScale: number): DisplaySize {
  return { width: box.width, minWidth: Math.ceil(box.width * minScale) };
}

export class LoadSequence {
  private latest = 0;

  begin(): () => boolean {
    const ticket = ++this.latest;
    return () => ticket === this.latest;
  }
}
