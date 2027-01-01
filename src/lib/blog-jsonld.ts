// Structured data (schema.org JSON-LD) for the blog.
//
// Every blog post carries a BlogPosting node and a BreadcrumbList,
// rendered into <head> by BlogPost.astro. Dates are normalised to ISO 8601
// with an explicit time and UTC offset: the post frontmatter carries
// date-only values, while Google News and the hypermedia feeds expect a
// full timestamp. The convention matches the Ribose hub (seo.ts): a bare
// date becomes midnight UTC so repeated builds stay byte-identical.

import { SITE_ORIGIN } from "./catalog";

/** Site-wide default Open Graph card, served from public/. */
export const OG_IMAGE = "/og-image.png";
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export type DateInput = string | Date | undefined | null;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Date-only input (or a Date from YAML frontmatter) to UTC midnight. */
const utcDateOf = (value: Date): string | undefined =>
  Number.isNaN(value.getTime()) ? undefined : value.toISOString().slice(0, 10);

/**
 * Normalise a frontmatter date or an ISO timestamp to an RFC 3339 stamp
 * carrying a time and a timezone:
 *
 * - `2027-01-01` -> `2027-01-01T00:00:00Z`
 * - a `Date` (YAML frontmatter) -> its UTC calendar date at midnight
 * - `2027-01-01T09:30:00+08:00` -> `2027-01-01T01:30:00Z`
 */
export function isoDateTime(value: DateInput): string | undefined {
  if (value == null) return undefined;

  if (value instanceof Date) {
    const date = utcDateOf(value);
    return date ? `${date}T00:00:00Z` : undefined;
  }

  const raw = String(value).trim();
  if (!raw) return undefined;
  if (ISO_DATE.test(raw)) return `${raw}T00:00:00Z`;

  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return undefined;
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** Resolve a site-relative path against the canonical origin. */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_ORIGIN}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export interface AuthorEntry {
  "@type": "Person";
  name: string;
}

/** One Person per byline author; names are never concatenated. */
export function authorEntries(authors: string[] | undefined): AuthorEntry[] {
  return (authors ?? [])
    .map((name) => (typeof name === "string" ? name.trim() : ""))
    .filter(Boolean)
    .map((name) => ({ "@type": "Person", name }));
}

export interface BlogPostingInput {
  title: string;
  description?: string;
  date: DateInput;
  /** Last substantive edit (the page's "Updated at" date). */
  modified?: DateInput;
  authors?: string[];
  /** Absolute canonical URL of the post. */
  url: string;
  /** Optional post image path or URL; defaults to the site card. */
  image?: string;
}

export function blogPostingJsonLd(
  input: BlogPostingInput,
): Record<string, unknown> | undefined {
  if (!input.title) return undefined;
  const datePublished = isoDateTime(input.date);
  if (!datePublished) return undefined;
  const dateModified = isoDateTime(input.modified) ?? datePublished;
  const authors = authorEntries(input.authors);
  const image = input.image
    ? { "@type": "ImageObject", url: absoluteUrl(input.image) }
    : {
        "@type": "ImageObject",
        url: absoluteUrl(OG_IMAGE),
        width: OG_IMAGE_WIDTH,
        height: OG_IMAGE_HEIGHT,
      };

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: input.title,
    ...(input.description ? { description: input.description } : {}),
    url: input.url,
    mainEntityOfPage: { "@type": "WebPage", "@id": input.url },
    datePublished,
    dateModified,
    ...(authors.length ? { author: authors } : {}),
    publisher: { "@type": "Organization", name: "Relaton", url: SITE_ORIGIN },
    image,
    isPartOf: {
      "@type": "Blog",
      name: "Relaton Blog",
      url: `${SITE_ORIGIN}/blog/`,
    },
    inLanguage: "en",
  };
}

/** Home > Blog > post trail for the article page. */
export function breadcrumbJsonLd(
  title: string,
  url: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
      { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE_ORIGIN}/blog/` },
      { "@type": "ListItem", position: 3, name: title, item: url },
    ],
  };
}
