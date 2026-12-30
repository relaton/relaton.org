import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const GENERAL_ROLES = [
  "author", "editor", "realizer", "performer", "translator", "adapter", "publisher", "distributor",
  "owner", "authorizer", "enabler", "subject", "printer", "sponsor",
];
const DOCUMENT_FUNCTIONS = [
  "responsible", "other", "former", "drafter", "approver", "secretariat", "proposer", "authority",
  "issuer", "drafting-organization", "mirror-of", "rapporteur",
];
const CONTRIBUTOR_ROLES = [...GENERAL_ROLES, ...DOCUMENT_FUNCTIONS];

function readPage(path: string): string {
  return readFileSync(new URL(`../src/pages/${path}`, import.meta.url), "utf8");
}

function sectionUnder(page: string, heading: string): string {
  const lines = page.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${heading} {#`) || line === heading);
  if (start === -1) throw new Error(`the page has no heading "${heading}"`);
  const level = heading.indexOf(" ");
  const length = lines.slice(start + 1).findIndex((line) => /^#+ /.test(line) && line.indexOf(" ") <= level);
  return lines.slice(start, length === -1 ? undefined : start + 1 + length).join("\n");
}

function definedTerms(section: string): string[] {
  return [...section.matchAll(/^`([^`]+)`\n: /gm)].map((match) => match[1]);
}

function firstColumnTerms(section: string): string[] {
  return [...section.matchAll(/^\| `([^`]+)` \|/gm)].map((match) => match[1]);
}

describe("contributor role documentation", () => {
  const contributorPage = readPage("model/contributor.md");

  it("defines each general role", () => {
    expect(definedTerms(sectionUnder(contributorPage, "### Role")).sort()).toEqual([...GENERAL_ROLES].sort());
  });

  it("defines each document function", () => {
    expect(firstColumnTerms(sectionUnder(contributorPage, "#### Document functions"))).toEqual(DOCUMENT_FUNCTIONS);
  });

  it("lists all roles, with the correct count, on the extensions page", () => {
    const section = sectionUnder(readPage("model/extensions.md"), "### Contributor Roles");
    expect(firstColumnTerms(section)).toEqual(CONTRIBUTOR_ROLES);
    expect(section).toContain(`Relaton defines **${CONTRIBUTOR_ROLES.length}**`);
  });

  it("gives the correct count and general roles on the ISO 690 page", () => {
    const page = readPage("model/iso-690/index.md");
    expect(page).toContain(`**${CONTRIBUTOR_ROLES.length} contributor roles**`);
    expect(page).toContain(`${GENERAL_ROLES.join(", ")}, and ${DOCUMENT_FUNCTIONS.length} [document functions]`);
  });
});

describe("unitRef documentation", () => {
  it("documents each attribute", () => {
    const section = sectionUnder(readPage("model/contributor.md"), "#### Unit reference of a subdivision");
    expect(firstColumnTerms(section)).toEqual(["ref", "scheme", "notation", "at"]);
    expect(section).toContain("<unitRef ");
  });
});
