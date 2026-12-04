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

export class LoadSequence {
  private latest = 0;

  begin(): () => boolean {
    const ticket = ++this.latest;
    return () => ticket === this.latest;
  }
}
