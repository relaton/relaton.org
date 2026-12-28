import { describe, expect, it } from "vitest";
import {
  BUSY_RETRY_DELAYS_MS,
  loadCitation,
  loadRecord,
  loadTimeline,
  recordFailureMessage,
} from "../src/lib/record-load";

const API = "https://api.relaton.org/v3";
const KEY = "ISO 9001:2015";
const ENCODED_KEY = "ISO%209001%3A2015";

type Answer = { status: number; body?: unknown } | Error;

const busy: Answer = { status: 503, body: { title: "Dataset busy", status: 503 } };

function stubApi(answers: Answer[]) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const events: string[] = [];
  const options = {
    fetchFn: async (url: string, init?: RequestInit): Promise<Response> => {
      const answer = answers[calls.length];
      calls.push({ url, init });
      events.push("fetch");
      if (!answer) throw new Error(`unexpected fetch ${url}`);
      if (answer instanceof Error) throw answer;
      return new Response(JSON.stringify(answer.body ?? {}), { status: answer.status });
    },
    isCurrent: () => true,
    wait: async (delay: number) => {
      events.push(`wait ${delay}`);
    },
    onBusy: () => {
      events.push("busy");
    },
  };
  return { calls, events, options };
}

describe("loadRecord", () => {
  it("gives the record of the encoded key", async () => {
    const { calls, events, options } = stubApi([{ status: 200, body: { id: "ISO9001" } }]);

    expect(await loadRecord(KEY, options)).toEqual({ status: "ok", value: { id: "ISO9001" } });
    expect(calls.map((call) => call.url)).toEqual([`${API}/documents/${ENCODED_KEY}`]);
    expect(events).toEqual(["fetch"]);
  });

  it("tries again after a 503 and reports busy before each wait", async () => {
    const { events, options } = stubApi([busy, busy, { status: 200, body: { id: "ISO9001" } }]);

    expect(await loadRecord(KEY, options)).toEqual({ status: "ok", value: { id: "ISO9001" } });
    expect(events).toEqual(["fetch", "busy", "wait 1000", "fetch", "busy", "wait 3000", "fetch"]);
  });

  it("gives busy when every attempt gets a 503", async () => {
    const { calls, events, options } = stubApi([busy, busy, busy, busy]);

    expect(await loadRecord(KEY, options)).toEqual({ status: "busy" });
    expect(calls).toHaveLength(BUSY_RETRY_DELAYS_MS.length + 1);
    expect(events.at(-1)).toBe("fetch");
  });

  it.each([
    ["not-found", { status: 404 }],
    ["failed", { status: 500 }],
    ["failed", new Error("network")],
  ] as [string, Answer][])("gives %s with no retry", async (status, answer) => {
    const { calls, options } = stubApi([answer]);

    expect(await loadRecord(KEY, options)).toEqual({ status });
    expect(calls).toHaveLength(1);
  });

  it("gives failed when the body is not JSON", async () => {
    const { options } = stubApi([]);
    const fetchFn = async () => new Response("<html>", { status: 200 });

    expect(await loadRecord(KEY, { ...options, fetchFn })).toEqual({ status: "failed" });
  });

  it("sends no more requests when the load becomes stale during a wait", async () => {
    const { calls, options } = stubApi([busy, { status: 200 }]);
    let isCurrent = true;
    const wait = async () => {
      isCurrent = false;
    };

    await loadRecord(KEY, { ...options, wait, isCurrent: () => isCurrent });

    expect(calls).toHaveLength(1);
  });

  it("does not report busy for a load that is already stale", async () => {
    const { events, options } = stubApi([busy]);

    await loadRecord(KEY, { ...options, isCurrent: () => false });

    expect(events).toEqual(["fetch"]);
  });
});

describe("loadTimeline", () => {
  it("gives the events after a 503", async () => {
    const event = { type: "published", direction: "self", key: KEY, docid: KEY, year: 2015, title: null };
    const { calls, options } = stubApi([busy, { status: 200, body: { events: [event] } }]);

    expect(await loadTimeline(KEY, options)).toEqual({ status: "ok", value: [event] });
    expect(calls[0]!.url).toBe(`${API}/documents/${ENCODED_KEY}/timeline`);
  });

  it("gives an empty list when the body has no events", async () => {
    const { options } = stubApi([{ status: 200, body: {} }]);

    expect(await loadTimeline(KEY, options)).toEqual({ status: "ok", value: [] });
  });
});

describe("loadCitation", () => {
  it("sends the same request again after a 503", async () => {
    const { calls, options } = stubApi([busy, { status: 200, body: { citation: "ISO 9001:2015, Quality" } }]);

    expect(await loadCitation(KEY, "apa", options)).toEqual({ status: "ok", value: "ISO 9001:2015, Quality" });
    expect(calls).toHaveLength(2);
    for (const { url, init } of calls) {
      expect(url).toBe(`${API}/cite`);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ key: KEY, style: "apa" });
    }
  });

  it("gives failed when the answer has no citation", async () => {
    const { options } = stubApi([{ status: 200, body: {} }]);

    expect(await loadCitation(KEY, "apa", options)).toEqual({ status: "failed" });
  });
});

describe("recordFailureMessage", () => {
  it("gives a different message for each failure", () => {
    expect(recordFailureMessage("busy")).toBe("The Relaton API is busy. Retry shortly.");
    expect(recordFailureMessage("failed")).toBe("The Relaton API did not answer. Retry shortly.");
    expect(recordFailureMessage("not-found")).toBe("The Relaton Index does not have this document.");
  });
});
