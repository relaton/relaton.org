import { describe, expect, it } from "vitest";
import {
  LoadSequence,
  estimateLabelWidth,
  fetchRelationGraph,
  graphDisplaySize,
  graphViewBox,
  mergeEdges,
  graphFailureMessage,
  isGraphEmpty,
} from "../src/lib/graph";

const API = "https://api.relaton.org/v3";

type Route = { status: number; body: unknown } | Error;

function stubFetch(route: Route) {
  const calls: string[] = [];
  const fetchStub = async (url: string): Promise<Response> => {
    calls.push(url);
    if (route instanceof Error) throw route;
    return new Response(JSON.stringify(route.body), { status: route.status });
  };
  return { fetchStub, calls };
}

const rfc8446Graph = {
  nodes: [],
  external: ["RFC5705", "RFC6066", "RFC9846"],
  edges: [
    { from: "RFC 8446", type: "updates", to: "RFC5705" },
    { from: "RFC 8446", type: "updates", to: "RFC6066" },
    { from: "RFC 8446", type: "obsoletedBy", to: "RFC9846" },
  ],
};

describe("fetchRelationGraph", () => {
  it("requests the graph of the encoded key at the given depth", async () => {
    const { fetchStub, calls } = stubFetch({ status: 200, body: rfc8446Graph });

    await fetchRelationGraph("ISO 9001:2015", 2, fetchStub);

    expect(calls).toEqual([`${API}/documents/ISO%209001%3A2015/graph?depth=2`]);
  });

  it("keeps an external-only graph, so it is not empty", async () => {
    const { fetchStub } = stubFetch({ status: 200, body: rfc8446Graph });

    const outcome = await fetchRelationGraph("RFC 8446", 1, fetchStub);

    expect(outcome.status).toBe("ok");
    expect(outcome.graph.nodes).toEqual([]);
    expect(outcome.graph.externals).toEqual(["RFC5705", "RFC6066", "RFC9846"]);
    expect(outcome.graph.edges).toHaveLength(3);
    expect(isGraphEmpty(outcome.graph)).toBe(false);
  });

  it("removes the root document from the related nodes", async () => {
    const { fetchStub } = stubFetch({
      status: 200,
      body: {
        nodes: [
          { key: "ISO 9001:2015", docid: "ISO 9001:2015" },
          { key: "ISO 9001:2008", docid: "ISO 9001:2008", year: 2008 },
        ],
        edges: [{ from: "ISO 9001:2015", type: "obsoletes", to: "ISO 9001:2008" }],
      },
    });

    const outcome = await fetchRelationGraph("ISO 9001:2015", 1, fetchStub);

    expect(outcome.graph.nodes.map((node) => node.key)).toEqual(["ISO 9001:2008"]);
    expect(outcome.graph.externals).toEqual([]);
  });

  it("gives an empty graph when the response has no relations", async () => {
    const { fetchStub } = stubFetch({ status: 200, body: { nodes: [], edges: [], external: [] } });

    const outcome = await fetchRelationGraph("ISO 1", 1, fetchStub);

    expect(outcome.status).toBe("ok");
    expect(isGraphEmpty(outcome.graph)).toBe(true);
  });

  it("reports busy for a 503", async () => {
    const { fetchStub } = stubFetch({ status: 503, body: { title: "Dataset busy", status: 503 } });

    const outcome = await fetchRelationGraph("RFC 8446", 1, fetchStub);

    expect(outcome.status).toBe("busy");
    expect(isGraphEmpty(outcome.graph)).toBe(true);
  });

  it("reports failed for another error status", async () => {
    const { fetchStub } = stubFetch({ status: 500, body: {} });

    expect((await fetchRelationGraph("RFC 8446", 1, fetchStub)).status).toBe("failed");
  });

  it("reports failed when the fetch throws", async () => {
    const { fetchStub } = stubFetch(new TypeError("network down"));

    expect((await fetchRelationGraph("RFC 8446", 1, fetchStub)).status).toBe("failed");
  });
});

describe("graphFailureMessage", () => {
  it("gives the busy message for busy", () => {
    expect(graphFailureMessage("busy")).toBe("The Relaton API is busy. Retry shortly.");
  });

  it("gives the no-answer message for failed", () => {
    expect(graphFailureMessage("failed")).toBe("The Relaton API did not answer. Retry shortly.");
  });
});

describe("LoadSequence", () => {
  it("marks a load as stale when a newer load starts", () => {
    const sequence = new LoadSequence();

    const isFirstCurrent = sequence.begin();
    expect(isFirstCurrent()).toBe(true);

    const isSecondCurrent = sequence.begin();
    expect(isFirstCurrent()).toBe(false);
    expect(isSecondCurrent()).toBe(true);
  });
});

describe("mergeEdges", () => {
  const root = "ISO 9001:2015";

  it("draws one edge for a relation and its inverse, labelled from the root", () => {
    const merged = mergeEdges(
      [
        { from: root, type: "updatedBy", to: "ISO 9001:2015/Amd 1:2024" },
        { from: "ISO 9001:2015/Amd 1:2024", type: "updates", to: root },
      ],
      root,
    );
    expect(merged).toEqual([
      { from: root, to: "ISO 9001:2015/Amd 1:2024", types: ["updatedBy"], label: "updatedBy" },
    ]);
  });

  it("uses the root side even when the inverse edge comes first", () => {
    const merged = mergeEdges(
      [
        { from: "ISO 9001:2026", type: "obsoletes", to: root },
        { from: root, type: "obsoletedBy", to: "ISO 9001:2026" },
      ],
      root,
    );
    expect(merged).toEqual([
      { from: root, to: "ISO 9001:2026", types: ["obsoletedBy"], label: "obsoletedBy" },
    ]);
  });

  it("joins different types from the root and removes duplicates", () => {
    const merged = mergeEdges(
      [
        { from: root, type: "updates", to: "B" },
        { from: root, type: "updates", to: "B" },
        { from: root, type: "obsoletes", to: "B" },
      ],
      root,
    );
    expect(merged).toEqual([{ from: root, to: "B", types: ["updates", "obsoletes"], label: "updates · obsoletes" }]);
  });

  it("uses the first source for a pair that does not touch the root", () => {
    const merged = mergeEdges(
      [
        { from: "B", type: "updates", to: "C" },
        { from: "C", type: "updatedBy", to: "B" },
      ],
      root,
    );
    expect(merged).toEqual([{ from: "B", to: "C", types: ["updates"], label: "updates" }]);
  });

  it("keeps an edge that has no inverse", () => {
    const merged = mergeEdges([{ from: "B", type: "cites", to: root }], root);
    expect(merged).toEqual([{ from: "B", to: root, types: ["cites"], label: "cites" }]);
  });
});

describe("graphViewBox", () => {
  const label = "ISO 9001:2015/Amd 1:2024";
  const width = estimateLabelWidth(label, 10.5);

  it("estimates a wider box for a longer label", () => {
    expect(width).toBeGreaterThan(estimateLabelWidth("ISO 9001", 10.5));
    expect(width).toBeCloseTo(label.length * 10.5 * 0.6);
  });

  it("extends to the left for an end-anchored label", () => {
    const box = graphViewBox([{ x: 85, y: 200, width, height: 10.5, anchor: "end" }], 0);
    expect(box.x).toBeCloseTo(85 - width);
    expect(box.width).toBeCloseTo(width);
  });

  it("extends to the right for a start-anchored label", () => {
    const box = graphViewBox(
      [
        { x: 0, y: 0, width: 0, height: 0, anchor: "middle" },
        { x: 600, y: 200, width, height: 10.5, anchor: "start" },
      ],
      0,
    );
    expect(box.x + box.width).toBeGreaterThan(640);
  });

  it("returns a finite padding box when there is no label", () => {
    expect(graphViewBox([], 8)).toEqual({ x: -8, y: -8, width: 16, height: 16 });
  });

  it("centres a middle-anchored label and adds the padding on all sides", () => {
    const box = graphViewBox([{ x: 320, y: 100, width: 40, height: 10, anchor: "middle" }], 8);
    expect(box.x).toBeCloseTo(320 - 20 - 8);
    expect(box.width).toBeCloseTo(40 + 16);
    expect(box.y).toBeLessThan(100 - 10);
    expect(box.y + box.height).toBeGreaterThan(100);
  });
});

describe("graphDisplaySize", () => {
  const box = { x: -10, y: -20, width: 400, height: 300 };

  it("keeps the natural width of the view box", () => {
    expect(graphDisplaySize(box, 0.75).width).toBe(400);
  });

  it("sets the minimum width from the minimum scale", () => {
    expect(graphDisplaySize(box, 0.75).minWidth).toBe(300);
  });

  it("rounds the minimum width up", () => {
    expect(graphDisplaySize({ ...box, width: 401 }, 0.75).minWidth).toBe(301);
  });

  it("gives the natural width as the minimum at scale 1", () => {
    expect(graphDisplaySize(box, 1)).toEqual({ width: 400, minWidth: 400 });
  });
});
