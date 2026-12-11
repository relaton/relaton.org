import { defineConfig } from "astro/config";
import vue from "@astrojs/vue";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import sitemap from "@astrojs/sitemap";
import { unified } from "@astrojs/markdown-remark";
import Slugger from "github-slugger";

const FULL_HTML_RAW = /^\n?<.*>\n?$/;

function headingText(node) {
  let text = "";
  for (const child of node.children ?? []) {
    if (child.type === "text") text += child.value;
    else if (child.type === "raw" && !FULL_HTML_RAW.test(child.value)) text += child.value;
    else if (Array.isArray(child.children)) text += headingText(child);
  }
  return text;
}

/**
 * Appends a VitePress-style permalink to every heading.
 *
 * Astro's own heading-id plugin runs *after* user rehype plugins, so this
 * plugin assigns the ids itself (with the same github-slugger algorithm) and
 * keeps them stable for the outline/TOC. The "#" itself is rendered by CSS so
 * it is not picked up as heading text (and does not leak into the TOC).
 */
function rehypeHeadingAnchors() {
  return (tree) => {
    const slugger = new Slugger();
    const headings = [];
    const collect = (node) => {
      if (node.type === "element" && /^h[1-6]$/.test(node.tagName ?? "")) headings.push(node);
      for (const child of node.children ?? []) collect(child);
    };
    collect(tree);

    for (const node of headings) {
      node.properties ??= {};
      if (typeof node.properties.id !== "string") {
        node.properties.id = slugger.slug(headingText(node));
      }
      const id = node.properties.id;
      node.children.push({
        type: "element",
        tagName: "a",
        properties: {
          href: `#${id}`,
          className: ["header-anchor"],
          ariaLabel: "Permalink to this section",
          "data-pagefind-ignore": "true",
        },
        children: [],
      });
    }
  };
}

export default defineConfig({
  site: "https://www.relaton.org",
  integrations: [vue(), mdx(), sitemap()],
  markdown: {
    processor: unified({
      rehypePlugins: [rehypeHeadingAnchors],
    }),
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
