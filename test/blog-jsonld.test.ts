import { describe, expect, it } from "vitest";
import {
  absoluteUrl,
  authorEntries,
  blogPostingJsonLd,
  breadcrumbJsonLd,
  isoDateTime,
  OG_IMAGE,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
} from "../src/lib/blog-jsonld";
import { SITE_ORIGIN } from "../src/lib/catalog";

const URL = "https://www.relaton.org/blog/2026-12-25-relaton-ruby-4-1/";

describe("isoDateTime", () => {
  it("gives a bare date a UTC midnight time", () => {
    expect(isoDateTime("2027-01-01")).toBe("2027-01-01T00:00:00Z");
  });

  it("treats a YAML Date as its UTC calendar date", () => {
    expect(isoDateTime(new Date("2027-01-01T00:00:00.000Z"))).toBe("2027-01-01T00:00:00Z");
  });

  it("normalises an offset timestamp to UTC and drops milliseconds", () => {
    expect(isoDateTime("2026-12-25T09:58:00+08:00")).toBe("2026-12-25T01:58:00Z");
    expect(isoDateTime("2026-12-25T09:58:00.123Z")).toBe("2026-12-25T09:58:00Z");
  });

  it("returns undefined for empty or unparseable values", () => {
    expect(isoDateTime(undefined)).toBeUndefined();
    expect(isoDateTime(null)).toBeUndefined();
    expect(isoDateTime("")).toBeUndefined();
    expect(isoDateTime("not a date")).toBeUndefined();
    expect(isoDateTime(new Date("invalid"))).toBeUndefined();
  });
});

describe("absoluteUrl", () => {
  it("resolves site paths against the origin and keeps absolute URLs", () => {
    expect(absoluteUrl("/og-image.png")).toBe(`${SITE_ORIGIN}/og-image.png`);
    expect(absoluteUrl("og-image.png")).toBe(`${SITE_ORIGIN}/og-image.png`);
    expect(absoluteUrl("https://example.com/card.png")).toBe("https://example.com/card.png");
  });
});

describe("authorEntries", () => {
  it("emits one Person per author, trimmed and never concatenated", () => {
    expect(authorEntries([" Ronald Tse ", "Nick Nicholas"])).toEqual([
      { "@type": "Person", name: "Ronald Tse" },
      { "@type": "Person", name: "Nick Nicholas" },
    ]);
  });

  it("skips blank entries", () => {
    expect(authorEntries(["", "  "])).toEqual([]);
    expect(authorEntries(undefined)).toEqual([]);
  });
});

describe("blogPostingJsonLd", () => {
  it("carries the article metadata, dates with time and timezone, image and publisher", () => {
    const ld = blogPostingJsonLd({
      title: "Relaton on Ruby 4.1",
      description: "Ruby 4.1.0 ships today.",
      date: "2026-12-25",
      modified: "2026-12-26",
      authors: ["Ronald Tse"],
      url: URL,
    });
    expect(ld).toMatchObject({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: "Relaton on Ruby 4.1",
      description: "Ruby 4.1.0 ships today.",
      url: URL,
      mainEntityOfPage: { "@type": "WebPage", "@id": URL },
      datePublished: "2026-12-25T00:00:00Z",
      dateModified: "2026-12-26T00:00:00Z",
      author: [{ "@type": "Person", name: "Ronald Tse" }],
      publisher: { "@type": "Organization", name: "Relaton", url: SITE_ORIGIN },
      image: {
        "@type": "ImageObject",
        url: `${SITE_ORIGIN}${OG_IMAGE}`,
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
      },
      isPartOf: { "@type": "Blog", name: "Relaton Blog", url: `${SITE_ORIGIN}/blog/` },
      inLanguage: "en",
    });
    expect(ld?.author).toBeInstanceOf(Array);
  });

  it("falls back to datePublished when there is no later edit", () => {
    const ld = blogPostingJsonLd({ title: "T", date: "2026-12-25", url: URL });
    expect(ld?.dateModified).toBe("2026-12-25T00:00:00Z");
  });

  it("uses a post image when given one", () => {
    const ld = blogPostingJsonLd({
      title: "T",
      date: "2026-12-25",
      url: URL,
      image: "/blog/2024-01-19/iso-2108-2017-cover.png",
    });
    expect(ld?.image).toEqual({
      "@type": "ImageObject",
      url: `${SITE_ORIGIN}/blog/2024-01-19/iso-2108-2017-cover.png`,
    });
  });

  it("omits author when there are no authors", () => {
    const ld = blogPostingJsonLd({ title: "T", date: "2026-12-25", url: URL });
    expect("author" in (ld ?? {})).toBe(false);
  });

  it("returns undefined without a title or a parseable date", () => {
    expect(blogPostingJsonLd({ title: "", date: "2026-12-25", url: URL })).toBeUndefined();
    expect(blogPostingJsonLd({ title: "T", date: "not a date", url: URL })).toBeUndefined();
  });
});

describe("breadcrumbJsonLd", () => {
  it("numbers Home > Blog > post from 1 with absolute URLs", () => {
    const ld = breadcrumbJsonLd("Relaton on Ruby 4.1", URL);
    expect(ld).toEqual({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
        { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_ORIGIN}/blog/` },
        { "@type": "ListItem", position: 3, name: "Relaton on Ruby 4.1", item: URL },
      ],
    });
  });
});
