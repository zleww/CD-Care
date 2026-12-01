// Shape of a legal document page. Plain data, rendered by
// src/components/legal/LegalDocument.tsx.

export type LegalBlock =
  | { kind: 'p'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  // Wording the owner or adviser must still decide.
  | { kind: 'todo'; text: string };

export type LegalSection = {
  id: string;
  title: string;
  blocks: LegalBlock[];
};

export type LegalText = {
  title: string;
  summary: string;
  sections: LegalSection[];
};
