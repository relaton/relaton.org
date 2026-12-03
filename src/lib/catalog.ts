export const SITE_ORIGIN = "https://www.relaton.org";

export const RELATON_INDEX_CATALOG = {
  "@type": "DataCatalog",
  name: "Relaton Index",
  url: `${SITE_ORIGIN}/records/`,
  description:
    "The open bibliographic index for standards and technical documents: one canonical record model across 30+ standards development organizations.",
  publisher: { "@type": "Organization", name: "Relaton", url: SITE_ORIGIN },
};

export function jsonLdScriptBody(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replaceAll(String.fromCharCode(0x2028), "\\u2028")
    .replaceAll(String.fromCharCode(0x2029), "\\u2029");
}
