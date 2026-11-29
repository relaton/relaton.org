export type TopicAnchor = {
  id: string;
  note: string;
};

export type TopicGroup = {
  label: string;
  query: string;
  flavor?: string;
};

export type Topic = {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  anchors: TopicAnchor[];
  groups: TopicGroup[];
};

export type ResolveCandidate = {
  key: string;
  title?: string;
  flavor?: string;
};

export const topics: Topic[] = [
  {
    slug: "ai-governance",
    title: "AI governance",
    tagline:
      "How the AI standards stack fits together: vocabulary first, management systems on top, risk alongside, applications at the edge.",
    description:
      "The standards landscape for artificial intelligence governance — concepts and vocabulary, AI management systems, risk guidance, and applied AI standards from the OGC, ITU, and NIST corpora.",
    anchors: [
      { id: "ISO/IEC 42001", note: "AI management system requirements" },
      { id: "ISO/IEC 22989", note: "AI concepts and terminology" },
      { id: "ISO/IEC 23894", note: "Guidance on AI risk management" },
      { id: "NIST AI 100-1", note: "US AI Risk Management Framework 1.0" },
      { id: "ITU-T Y.4800", note: "Requirements for network-based AI" },
    ],
    groups: [
      { label: "Foundations and vocabulary", query: "artificial intelligence vocabulary", flavor: "iec" },
      { label: "Management systems", query: "artificial intelligence management system" },
      { label: "Risk and assurance", query: "artificial intelligence risk" },
      { label: "Applied AI across the corpus", query: "artificial intelligence" },
    ],
  },
  {
    slug: "information-security",
    title: "Information security",
    tagline: "The ISM canon and the control catalogues built around it.",
    description:
      "Information security management systems and control catalogues — the ISO/IEC 27000 family and the NIST SP 800 series.",
    anchors: [
      { id: "ISO/IEC 27001", note: "Information security management systems" },
      { id: "ISO/IEC 27002", note: "Code of practice for security controls" },
      { id: "NIST SP 800-53", note: "US federal security and privacy controls" },
    ],
    groups: [
      { label: "Management systems", query: "information security management", flavor: "iec" },
      { label: "Security techniques", query: "security techniques", flavor: "iec" },
      { label: "Cybersecurity across the corpus", query: "cybersecurity" },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy",
    tagline: "Privacy frameworks, PII controls, and impact assessment.",
    description:
      "Privacy management and personally identifiable information standards — the ISO/IEC privacy framework and the PII extension to ISO/IEC 27001.",
    anchors: [
      { id: "ISO/IEC 27701", note: "PII management extension to ISO/IEC 27001" },
      { id: "ISO/IEC 29100", note: "Privacy framework" },
    ],
    groups: [
      { label: "Privacy frameworks", query: "privacy framework", flavor: "iec" },
      { label: "Personally identifiable information", query: "identifiable information", flavor: "iec" },
      { label: "Privacy across the corpus", query: "privacy" },
    ],
  },
  {
    slug: "sustainability",
    title: "Sustainability",
    tagline: "Environmental management, life-cycle assessment, and green ICT.",
    description:
      "Environmental management systems, life-cycle assessment, and the environmental engineering side of ICT standards.",
    anchors: [
      { id: "ISO 14001", note: "Environmental management systems" },
      { id: "ISO 14040", note: "Life-cycle assessment principles" },
    ],
    groups: [
      { label: "Environmental management", query: "environmental management", flavor: "iso" },
      { label: "Green ICT and environmental engineering", query: "environmental", flavor: "etsi" },
      { label: "Sustainability across the corpus", query: "sustainability" },
    ],
  },
  {
    slug: "quality-and-risk",
    title: "Quality and risk",
    tagline: "The management-system canon: quality, auditing, and risk.",
    description:
      "The quality management canon and the risk and auditing standards that surround it — the most-cited management standards in the corpus.",
    anchors: [
      { id: "ISO 9001", note: "Quality management systems requirements" },
      { id: "ISO 19011", note: "Guidelines for auditing management systems" },
      { id: "ISO 31000", note: "Risk management guidelines" },
    ],
    groups: [
      { label: "Quality management", query: "quality management", flavor: "iso" },
      { label: "Auditing", query: "auditing", flavor: "iso" },
      { label: "Risk management", query: "risk management", flavor: "iso" },
    ],
  },
];
