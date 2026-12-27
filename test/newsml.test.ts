import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { validateOutput } from "newsmlg2";
import { beforeAll, describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "..");
const BLOG_DIR = join(ROOT, "src/pages/blog");
const DIST_DIR = join(ROOT, "dist");
const OUT_DIR = join(DIST_DIR, "news-data");
const DATED_POST_RE = /^(\d{4}-\d{2}-\d{2}-.*)\.(md|adoc)$/;

const datedSlugs = readdirSync(BLOG_DIR)
  .map((name) => name.match(DATED_POST_RE)?.[1])
  .filter((slug): slug is string => Boolean(slug))
  .sort();

function snapshotTree(dir: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const [k, v] of snapshotTree(full)) {
        files.set(join(entry.name, k), v);
      }
    } else {
      files.set(entry.name, readFileSync(full));
    }
  }
  return files;
}

describe("NewsML-G2 spoke feed", () => {
  beforeAll(() => {
    execSync("npm run build", { cwd: ROOT, stdio: "pipe" });
  }, 240_000);

  it("passes newsmlg2 validateOutput", () => {
    expect(validateOutput(OUT_DIR)).toEqual([]);
  });

  it("emits one article package and one <newsItem> per dated post", () => {
    expect(datedSlugs.length).toBeGreaterThan(0);

    const articlesDir = join(OUT_DIR, "articles");
    const emittedDirs = readdirSync(articlesDir).sort();
    expect(emittedDirs).toEqual(datedSlugs);

    for (const slug of datedSlugs) {
      expect(existsSync(join(articlesDir, slug, "newsml.xml"))).toBe(true);
      expect(existsSync(join(articlesDir, slug, "body.md"))).toBe(true);
    }

    const feedXml = readFileSync(join(OUT_DIR, "newsml.xml"), "utf8");
    const newsItems = feedXml.match(/<newsItem\b/g) ?? [];
    expect(newsItems).toHaveLength(datedSlugs.length);
  });

  it("points every canonical at the matching built blog page", () => {
    const feedXml = readFileSync(join(OUT_DIR, "newsml.xml"), "utf8");
    const canonicals = [...feedXml.matchAll(/<link\s+rel="irel:canonical"\s+href="([^"]+)"/g)].map(
      (m) => m[1],
    );

    expect(canonicals).toHaveLength(datedSlugs.length);
    const expectedCanonicals = datedSlugs
      .map((slug) => `https://www.relaton.org/blog/${slug}/`)
      .sort();
    expect([...canonicals].sort()).toEqual(expectedCanonicals);

    for (const slug of datedSlugs) {
      expect(existsSync(join(DIST_DIR, "blog", slug, "index.html"))).toBe(true);
    }
  });

  it("produces byte-identical output when re-emitted", () => {
    const before = snapshotTree(OUT_DIR);
    execSync("node scripts/emit-newsml.mjs", { cwd: ROOT, stdio: "pipe" });
    const after = snapshotTree(OUT_DIR);

    expect([...after.keys()].sort()).toEqual([...before.keys()].sort());
    for (const [relPath, buf] of before) {
      expect(after.get(relPath)?.equals(buf), `${relPath} changed on re-emit`).toBe(true);
    }
  });
});
