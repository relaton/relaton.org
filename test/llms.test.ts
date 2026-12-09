import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const LLMS = readFileSync(new URL("../public/llms.txt", import.meta.url), "utf8");

function endpointLine(path: string): string {
  const line = LLMS.split("\n").find((entry) => entry.includes(`GET https://api.relaton.org${path}?`));
  if (!line) throw new Error(`llms.txt has no line for ${path}`);
  return line;
}

describe("llms.txt", () => {
  it.each(["/v3/search", "/v3/documents"])("documents the year filter on %s", (path) => {
    expect(endpointLine(path)).toContain("&year=<year>");
  });

  it("gives a year-filtered listing example", () => {
    expect(endpointLine("/v3/documents")).toContain("/v3/documents?flavor=iso&year=2015");
  });

  it("gives a year-filtered free-text example", () => {
    expect(endpointLine("/v3/search")).toContain("/v3/search?q=quality%20management&flavor=iso&year=2015");
  });
});
