import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { documentFormatUrl, useApiDemo } from "../src/lib/api-demo";

const RFC_URL = "https://api.relaton.org/v3/documents/RFC%208446";

interface PendingRequest {
  url: string;
  answer: (body: string, status?: number) => Promise<void>;
  fail: (error: Error) => Promise<void>;
}

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function startDemo() {
  const requests: PendingRequest[] = [];
  const fetchFn = (url: string): Promise<Response> =>
    new Promise((resolve, reject) => {
      requests.push({
        url,
        answer: async (body, status = 200) => {
          resolve(new Response(body, { status, statusText: status === 500 ? "Internal Server Error" : "" }));
          await settle();
        },
        fail: async (error) => {
          reject(error);
          await settle();
        },
      });
    });
  return { requests, demo: useApiDemo(fetchFn) };
}

describe("documentFormatUrl", () => {
  it.each(["json", "xml", "yaml"] as const)("selects %s and encodes the key", (format) => {
    expect(documentFormatUrl("OIML B 10-1:2004", format)).toBe(
      `https://api.relaton.org/v3/documents/OIML%20B%2010-1%3A2004?format=${format}`,
    );
  });
});

describe("useApiDemo", () => {
  it("shows the fetched JSON with indentation and its URL", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = " RFC 8446 ";
    demo.fetchDocument();
    expect(demo.loading.value).toBe(true);
    await requests[0].answer('{"id":"RFC8446"}');

    expect(demo.loading.value).toBe(false);
    expect(demo.loadedDocument.value).toEqual({
      text: '{\n  "id": "RFC8446"\n}',
      format: "json",
      url: `${RFC_URL}?format=json`,
    });
  });

  it("fetches again in the selected format after a result", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].answer("{}");

    demo.format.value = "xml";
    await nextTick();
    expect(requests.map(({ url }) => url)).toEqual([`${RFC_URL}?format=json`, `${RFC_URL}?format=xml`]);
    await requests[1].answer("<bibdata/>");

    expect(demo.loadedDocument.value).toEqual({
      text: "<bibdata/>",
      format: "xml",
      url: `${RFC_URL}?format=xml`,
    });
  });

  it("sends no request for a format change before the first fetch", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.format.value = "yaml";
    await nextTick();
    expect(requests).toHaveLength(0);

    demo.fetchDocument();
    expect(requests[0].url).toBe(`${RFC_URL}?format=yaml`);
  });

  it("sends no request without a key", () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "  ";
    demo.fetchDocument();
    expect(requests).toHaveLength(0);
  });

  it("fetches again after an error and clears the error", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.format.value = "xml";
    await nextTick();
    demo.fetchDocument();
    await requests[0].answer("", 406);
    expect(demo.error.value).toContain("No XML serialization");

    demo.format.value = "yaml";
    await nextTick();
    expect(demo.error.value).toBe("");
    await requests[1].answer("id: RFC8446");
    expect(demo.loadedDocument.value?.text).toBe("id: RFC8446");
  });

  it("uses the last requested key when the edited key was not fetched", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].answer("{}");

    demo.reference.value = "XEP 0001";
    expect(demo.loadedDocument.value?.url).toBe(`${RFC_URL}?format=json`);
    demo.format.value = "yaml";
    await nextTick();
    expect(requests[1].url).toBe(`${RFC_URL}?format=yaml`);
  });

  it("keeps the previous document while the next format loads", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].answer("{}");

    demo.format.value = "xml";
    await nextTick();
    expect(demo.loading.value).toBe(true);
    expect(demo.loadedDocument.value?.format).toBe("json");
    await requests[1].answer("<bibdata/>");
    expect(demo.loading.value).toBe(false);
    expect(demo.loadedDocument.value?.format).toBe("xml");
  });

  it("removes the previous document when the next request fails", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].answer("{}");
    demo.format.value = "xml";
    await nextTick();
    await requests[1].answer("", 406);
    expect(demo.loadedDocument.value).toBeNull();

    demo.format.value = "yaml";
    await nextTick();
    await requests[2].answer("id: RFC8446");
    demo.format.value = "json";
    await nextTick();
    await requests[3].fail(new TypeError("Failed to fetch"));
    expect(demo.loadedDocument.value).toBeNull();
    logged.mockRestore();
  });

  it("ignores a late response and a late failure of an older request", async () => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    demo.format.value = "xml";
    await nextTick();
    demo.format.value = "yaml";
    await nextTick();

    await requests[0].fail(new TypeError("late"));
    expect(demo.loading.value).toBe(true);
    expect(demo.error.value).toBe("");

    await requests[2].answer("id: RFC8446");
    await requests[1].answer("<bibdata/>");
    expect(demo.loading.value).toBe(false);
    expect(demo.loadedDocument.value?.format).toBe("yaml");
    expect(demo.loadedDocument.value?.text).toBe("id: RFC8446");
  });

  it.each([
    [404, "No bibliographic data found for this key."],
    [406, "No XML serialization is stored for this document — try JSON or YAML."],
    [500, "Server returned 500 Internal Server Error."],
  ])("shows the message for status %i", async (status, message) => {
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].answer("", status);
    expect(demo.error.value).toBe(message);
    expect(demo.loadedDocument.value).toBeNull();
    expect(demo.loading.value).toBe(false);
  });

  it.each([
    [new TypeError("Failed to fetch"), "Network error: Failed to fetch"],
    [new DOMException("Aborted", "AbortError"), "Request timed out. Please try again."],
  ])("shows the message for %s", async (failure, message) => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { demo, requests } = startDemo();
    demo.reference.value = "RFC 8446";
    demo.fetchDocument();
    await requests[0].fail(failure);
    expect(demo.error.value).toBe(message);
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
