import { describe, expect, it } from "vitest";
import {
  LoadSequence,
  fetchRelationGraph,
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
