#!/usr/bin/env node
// Generates src/data/generated/last-updated.json: a map of site route -> last
// commit date (YYYY-MM-DD) for the markdown source of that route. Restores the
// VitePress `lastUpdated: true` behaviour lost in the Astro migration.
//
// Needs full git history for per-file dates: run with a complete checkout
// (actions/checkout `fetch-depth: 0`). On a shallow clone every file reports
// the clone's oldest commit date, so the script warns about it.

import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PAGES_DIR = path.join(ROOT, "src", "pages");
const CONTENT_DIRS = [
  path.join(ROOT, "flavors", "content"),
  path.join(ROOT, "software", "content"),
];
const OUT_FILE = path.join(ROOT, "src", "data", "generated", "last-updated.json");

function listMarkdownFiles(dir) {
  const files = [];
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      const full = path.join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.(md|mdx)$/.test(entry)) files.push(full);
    }
  };
  walk(dir);
  return files;
}

/** Site route served by this markdown file, or null when unrelated. */
function routeFor(file) {
  const relative = path.relative(ROOT, file).replace(/\\/g, "/");
  if (relative.startsWith("src/pages/")) {
    return relative
      .replace(/^src\/pages\//, "/")
      .replace(/\.(md|mdx)$/, "")
      .replace(/\/index$/, "/")
      .replace(/\/$/, "") || "/";
  }
  if (relative.startsWith("flavors/content/")) {
    return `/flavors/${path.basename(relative, ".md")}`;
  }
  if (relative.startsWith("software/content/")) {
    return `/software/${path.basename(relative, ".md")}`;
  }
  return null;
}

function isShallow() {
  try {
    return execFileSync("git", ["rev-parse", "--is-shallow-repository"], { cwd: ROOT, encoding: "utf8" }).trim() === "true";
  } catch {
    return false;
  }
}

function lastCommitDate(file) {
  const relative = path.relative(ROOT, file);
  try {
    const output = execFileSync("git", ["log", "-1", "--format=%cI", "--", relative], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (output) return output.slice(0, 10);
  } catch {
    // Not a git checkout (or git unavailable): fall back to the file mtime.
  }
  try {
    return statSync(file).mtime.toISOString().slice(0, 10);
  } catch {
    return null;
  }
}

const map = {};
for (const file of [...listMarkdownFiles(PAGES_DIR), ...CONTENT_DIRS.flatMap(listMarkdownFiles)]) {
  const route = routeFor(file);
  const date = route && lastCommitDate(file);
  if (date) map[route] = date;
}

const sorted = Object.fromEntries(Object.keys(map).sort().map((key) => [key, map[key]]));
mkdirSync(path.dirname(OUT_FILE), { recursive: true });
writeFileSync(OUT_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`last-updated: ${Object.keys(sorted).length} route(s) -> ${path.relative(ROOT, OUT_FILE)}`);

if (isShallow()) {
  console.warn("last-updated: shallow git clone detected; every date is the clone root commit. Use fetch-depth: 0 for real dates.");
}
