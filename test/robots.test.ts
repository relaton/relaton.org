import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROBOTS = readFileSync(new URL("../public/robots.txt", import.meta.url), "utf8");

const BLOCKED_CRAWLERS = [
  "Amazonbot",
  "Applebot-Extended",
  "Bytespider",
  "CCBot",
  "ClaudeBot",
  "Diffbot",
  "Google-Extended",
  "GPTBot",
  "omgili",
  "anthropic-ai",
  "Claude-Web",
  "cohere-ai",
  "MistralAI-Training",
  "meta-externalagent",
  "GoogleOther",
  "Baiduspider",
  "PetalBot",
  "AwarioSmartBot",
  "AwarioRssBot",
  "Google-CloudVertexBot",
  "QualifiedBot",
  "Cotoyogi",
  "ICC-Crawler",
  "atlassian-bot",
  "FishBot",
  "BorderxBot",
  "NavuBot",
  "SemrushBot-SWA",
  "WARDBot",
  "magpie-crawler",
  "KimiBot",
  "CitibotSiteCrawler",
];

const RETRIEVAL_AGENTS = [
  "ChatGPT-User",
  "OAI-SearchBot",
  "Claude-User",
  "Claude-SearchBot",
  "Perplexity-User",
  "PerplexityBot",
];

interface RobotsGroup {
  agents: string[];
  rules: string[];
}

function robotsGroups(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  for (const raw of text.split("\n")) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const [field, ...rest] = line.split(":");
    const name = field!.trim().toLowerCase();
    const value = rest.join(":").trim();
    if (name === "user-agent") {
      if (!current || current.rules.length > 0) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
    } else if (current && name !== "sitemap") {
      current.rules.push(`${name}: ${value}`);
    }
  }
  return groups;
}

function rulesFor(agent: string): string[] {
  const groups = robotsGroups(ROBOTS);
  const own = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  const chosen = own.length > 0 ? own : groups.filter((group) => group.agents.includes("*"));
  return chosen.flatMap((group) => group.rules);
}

describe("robots.txt AI policy", () => {
  it("allows search and AI answers, and reserves training", () => {
    expect(rulesFor("*")).toContain("content-signal: search=yes, ai-input=yes, ai-train=no, use=reference");
  });

  it.each(BLOCKED_CRAWLERS)("disallows the crawler %s", (agent) => {
    expect(rulesFor(agent)).toContain("disallow: /");
  });

  it.each(RETRIEVAL_AGENTS)("lets the retrieval agent %s read the site", (agent) => {
    expect(rulesFor(agent)).not.toContain("disallow: /");
    expect(rulesFor(agent)).toContain("allow: /");
  });

  it("has one group for all other agents", () => {
    expect(robotsGroups(ROBOTS).filter((group) => group.agents.includes("*"))).toHaveLength(1);
  });

  it("lists the site and record sitemaps", () => {
    expect(ROBOTS).toContain("Sitemap: https://www.relaton.org/sitemap-index.xml");
    expect(ROBOTS).toContain("Sitemap: https://www.relaton.org/sitemaps/records.xml");
  });
});
