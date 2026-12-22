import { describe, expect, it } from "vitest";
import iso9001 from "./fixtures/iso-9001-2015.json";
import {
  abstractOf,
  explorerUrl,
  doctypeOf,
  flavorOf,
  indexedDate,
  keyFromPath,
  languagesOf,
  primaryDocid,
  publishedDate,
  publisherLinks,
  publisherName,
  recordPath,
  relationsOf,
  sourceRepositoryUrl,
  statusOf,
  titleOf,
} from "../src/lib/record";

describe("record field helpers on ISO 9001:2015", () => {
  it("reads the primary docidentifier", () => {
    expect(primaryDocid(iso9001)).toBe("ISO 9001:2015");
  });

  it("prefers the full English main title", () => {
    expect(titleOf(iso9001)).toBe("Quality management systems - Requirements");
  });

  it("reads the published date from `at`", () => {
    expect(publishedDate(iso9001)).toBe("2015-09-22");
  });

  it("reads flavor and doctype from ext", () => {
    expect(flavorOf(iso9001)).toBe("iso");
    expect(doctypeOf(iso9001)).toBe("international-standard");
  });

  it("formats a stage/substage status", () => {
    expect(statusOf(iso9001)).toBe("95.99");
  });

  it("labels the publisher links from source[]", () => {
    expect(publisherLinks(iso9001)).toEqual([
      { label: "Publisher page", url: "https://www.iso.org/standard/62085.html" },
      { label: "Online browsing platform", url: "https://www.iso.org/obp/ui/en/#!iso:std:62085:en" },
      { label: "RSS", url: "https://www.iso.org/contents/data/standard/06/20/62085.detail.rss" },
    ]);
  });

  it("names the publisher organization", () => {
    expect(publisherName(iso9001)).toBe("International Organization for Standardization");
  });

  it("reads the English abstract", () => {
    expect(abstractOf(iso9001)).toMatch(/^ISO 9001:2015 specifies requirements/);
  });

  it("reads the languages", () => {
    expect(languagesOf(iso9001)).toEqual(["ar", "en", "es", "fr", "ru"]);
  });

  it("lists relations with their target docid and date", () => {
    expect(relationsOf(iso9001)[0]).toEqual({ type: "obsoletes", docid: "ISO 9001:2008", date: "2008-11-13" });
  });
});

describe("record field helpers on sparse input", () => {
  it("returns empty values for a missing document", () => {
    expect(primaryDocid(null)).toBeNull();
    expect(titleOf({})).toBeNull();
    expect(publishedDate({ date: "x" })).toBeNull();
    expect(statusOf({ status: "withdrawn" })).toBe("withdrawn");
    expect(publisherLinks({ source: [{ type: "src", content: "javascript:alert(1)" }] })).toEqual([]);
    expect(relationsOf({})).toEqual([]);
  });

  it("falls back to the first docidentifier without a primary flag", () => {
    expect(primaryDocid({ docidentifier: [{ content: "RFC 8446", type: "IETF" }] })).toBe("RFC 8446");
  });
});

describe("record paths", () => {
  it("encodes keys with slashes, colons, spaces and parentheses", () => {
    expect(recordPath("ANSI/IEEE 802.5-1992 (ISO/IEC 8802-5)")).toBe(
      "/records/ANSI%2FIEEE%20802.5-1992%20(ISO%2FIEC%208802-5)/",
    );
  });

  it("round-trips a key through the path", () => {
    const key = "ISO/IEC 27001:2022";
    expect(keyFromPath(recordPath(key))).toBe(key);
  });

  it("does not take the index page or nested paths as a record", () => {
    expect(keyFromPath("/records/")).toBeNull();
    expect(keyFromPath("/records")).toBeNull();
    expect(keyFromPath("/records/a/b/")).toBeNull();
    expect(keyFromPath("/topics/x/")).toBeNull();
  });

  it("does not throw on a malformed escape", () => {
    expect(keyFromPath("/records/%E0%A4%A/")).toBeNull();
  });
});

describe("explorer URL", () => {
  it("keeps the record path while a record is open", () => {
    expect(
      explorerUrl({ pathname: "/records/ISO%209001/", query: "iso", selectedKey: "ISO9001", docid: "ISO 9001:2015" }),
    ).toBe("/records/ISO%209001%3A2015/");
  });

  it("leaves the record path for the index when the record closes", () => {
    expect(explorerUrl({ pathname: "/records/ISO%209001/", query: " iec ", selectedKey: null, docid: null })).toBe(
      "/records/?q=iec",
    );
    expect(explorerUrl({ pathname: "/records/ISO%209001/", query: "", selectedKey: null, docid: null })).toBe(
      "/records/",
    );
  });

  it("puts the query and the key in the index search parameters", () => {
    expect(explorerUrl({ pathname: "/records/", query: "iso 9001", selectedKey: "ISO9001", docid: "ISO 9001" })).toBe(
      "/records/?q=iso+9001&key=ISO9001",
    );
    expect(explorerUrl({ pathname: "/records/", query: "", selectedKey: null, docid: null })).toBe("/records/");
  });
});

describe("record provenance", () => {
  it("links the source repository of the flavor", () => {
    expect(sourceRepositoryUrl("iso", "relaton/relaton-data-iso")).toBe("https://github.com/relaton/relaton-data-iso");
  });

  it("falls back to the relaton-data repository of the flavor", () => {
    expect(sourceRepositoryUrl("cie", null)).toBe("https://github.com/relaton/relaton-data-cie");
  });

  it("gives no repository without a flavor or a repo", () => {
    expect(sourceRepositoryUrl(null, null)).toBeNull();
  });

  it("does not link a repo that is not an owner/name pair", () => {
    expect(sourceRepositoryUrl("iso", "javascript:alert(1)")).toBe("https://github.com/relaton/relaton-data-iso");
    expect(sourceRepositoryUrl("../x", null)).toBeNull();
  });

  it("reads the date of the index time", () => {
    expect(indexedDate("2026-12-02T12:41:43.547Z")).toBe("2026-12-02");
    expect(indexedDate("2026-12-02")).toBe("2026-12-02");
  });

  it("gives no date for a missing or malformed index time", () => {
    expect(indexedDate(null)).toBeNull();
    expect(indexedDate("yesterday")).toBeNull();
  });
});
