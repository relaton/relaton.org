import { describe, expect, it } from "vitest";
import { SEARCH_LIMIT, searchRecords } from "../src/lib/search";

const API = "https://api.relaton.org/v3";

type Route = { status: number; body: unknown } | Error;

function stubFetch(routes: Record<string, Route>) {
  const calls: string[] = [];
  const fetchStub = async (url: string): Promise<Response> => {
    calls.push(url);
    const path = url.replace(API, "").split("?")[0]!;
    const route = routes[path];
    if (!route) throw new Error(`unexpected fetch ${url}`);
    if (route instanceof Error) throw route;
    return new Response(JSON.stringify(route.body), { status: route.status });
  };
  return { fetchStub, calls };
}

function candidate(key: string) {
  return { key, docid: key, title: `${key} title`, flavor: "iso", year: null };
}

function item(key: string) {
  return { key, docid: key, title: `${key} title`, flavor: "iso" };
}

const busy = { status: 503, body: { title: "Dataset busy", status: 503 } };

describe("searchRecords", () => {
  it("puts resolve candidates first for an identifier query", async () => {
    const { fetchStub, calls } = stubFetch({
      "/resolve": { status: 200, body: { parse_ok: true, candidates: [candidate("ISO 9001:1987"), candidate("ISO 9001:2015")] } },
      "/documents": { status: 200, body: { items: [item("GOST R 18091-2016"), item("ISO 9001:2015")], fuzzy_hits: [] } },
    });

    const result = await searchRecords("ISO 9001", fetchStub);

    expect(result.status).toBe("ok");
    expect(result.hits.map((h) => h.key)).toEqual(["ISO 9001:1987", "ISO 9001:2015", "GOST R 18091-2016"]);
    expect(calls[0]).toBe(`${API}/resolve?q=ISO%209001&limit=${SEARCH_LIMIT}`);
  });

  it("uses resolve candidates even when the parse fails", async () => {
    const { fetchStub } = stubFetch({
      "/resolve": { status: 200, body: { parse_ok: false, candidates: [candidate("ISO 9001:1987")] } },
      "/documents": { status: 200, body: { items: [], fuzzy_hits: [] } },
    });

    const result = await searchRecords("iso 9001", fetchStub);

    expect(result.hits.map((h) => h.key)).toEqual(["ISO 9001:1987"]);
  });

  it("does not call the documents list when resolve fills the page", async () => {
    const candidates = Array.from({ length: SEARCH_LIMIT }, (_, n) => candidate(`ISO 9001:${1987 + n}`));
    const { fetchStub, calls } = stubFetch({
      "/resolve": { status: 200, body: { parse_ok: true, candidates } },
    });

    const result = await searchRecords("ISO 9001", fetchStub);

    expect(result.hits).toHaveLength(SEARCH_LIMIT);
    expect(calls).toHaveLength(1);
  });

  it("does not send a query without a digit to resolve", async () => {
    const { fetchStub, calls } = stubFetch({
      "/documents": { status: 200, body: { items: [item("ISO 9001:2015")], fuzzy_hits: [] } },
    });

    await searchRecords("quality management", fetchStub);

    expect(calls).toEqual([`${API}/documents?q=quality%20management&limit=${SEARCH_LIMIT}`]);
  });

  it("adds fuzzy hits after the items, with no duplicate keys", async () => {
    const { fetchStub } = stubFetch({
      "/documents": {
        status: 200,
        body: {
          items: [item("RFC 8446")],
          fuzzy_hits: [
            { key: "RFC 8446", flavor: "ietf", docid: "RFC 8446", title: "TLS 1.3", highlight: "" },
            { key: "RFC 8447", flavor: "ietf", docid: "RFC 8447", title: "TLS registries", highlight: "" },
          ],
        },
      },
      "/resolve": { status: 200, body: { parse_ok: true, candidates: [] } },
    });

    const result = await searchRecords("RFC 844", fetchStub);

    expect(result.hits.map((h) => h.key)).toEqual(["RFC 8446", "RFC 8447"]);
  });

  it("keeps the docid, title, flavor and year of a hit", async () => {
    const { fetchStub } = stubFetch({
      "/documents": { status: 200, body: { items: [{ key: "k", docid: null, title: null, flavor: "iso" }], fuzzy_hits: [] } },
    });

    const result = await searchRecords("quality", fetchStub);

    expect(result.hits).toEqual([{ key: "k", docid: "k", title: null, flavor: "iso", year: null }]);
  });

  it("caps the hits at the search limit", async () => {
    const items = Array.from({ length: SEARCH_LIMIT }, (_, n) => item(`ISO ${n}`));
    const { fetchStub } = stubFetch({
      "/documents": { status: 200, body: { items, fuzzy_hits: [item("ISO extra")] } },
    });

    const result = await searchRecords("quality", fetchStub);

    expect(result.hits).toHaveLength(SEARCH_LIMIT);
  });

  it("reports busy when the API returns 503 and there are no hits", async () => {
    const { fetchStub } = stubFetch({ "/resolve": busy, "/documents": busy });

    const result = await searchRecords("ISO 9001", fetchStub);

    expect(result).toEqual({ status: "busy", hits: [] });
  });

  it("reports failed for another API error with no hits", async () => {
    const { fetchStub } = stubFetch({ "/documents": { status: 500, body: {} } });

    expect(await searchRecords("quality", fetchStub)).toEqual({ status: "failed", hits: [] });
  });

  it("reports failed for a network error with no hits", async () => {
    const { fetchStub } = stubFetch({ "/documents": new TypeError("Failed to fetch") });

    expect(await searchRecords("quality", fetchStub)).toEqual({ status: "failed", hits: [] });
  });

  it("keeps the hits of one lane when the other lane fails", async () => {
    const { fetchStub } = stubFetch({
      "/resolve": { status: 200, body: { parse_ok: true, candidates: [candidate("ISO 9001:2015")] } },
      "/documents": busy,
    });

    const result = await searchRecords("ISO 9001", fetchStub);

    expect(result).toEqual({ status: "ok", hits: [{ key: "ISO 9001:2015", docid: "ISO 9001:2015", title: "ISO 9001:2015 title", flavor: "iso", year: null }] });
  });

  it("returns no hits and no call for a blank query", async () => {
    const { fetchStub, calls } = stubFetch({});

    expect(await searchRecords("   ", fetchStub)).toEqual({ status: "ok", hits: [] });
    expect(calls).toHaveLength(0);
  });
});
