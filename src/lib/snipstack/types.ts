export type SnippetKind = "code" | "cli" | "prompt" | "sql";

export type SortMode = "pinned" | "popular" | "alpha";

export interface SnippetVariable {
  name: string;
  defaultValue?: string;
  choices?: string[];
}

export interface Snippet {
  id: string;
  slug: string;
  title: string;
  kind: SnippetKind;
  language: string;
  folder: string;
  tags: string[];
  description: string;
  body: string;
  pinned: boolean;
  usageCount: number;
  updatedAt: string;
}

export interface VaultDocument {
  schemaVersion: "snipstack/v1";
  name: string;
  updatedAt: string;
  snippets: Snippet[];
}

export type TemplateToken =
  | { type: "text"; value: string }
  | {
      type: "var";
      raw: string;
      name: string;
      defaultValue?: string;
      choices?: string[];
    };

export interface RenderResult {
  output: string;
  unresolved: string[];
  usedDefaults: string[];
}

export interface ParsedQuery {
  kind?: SnippetKind;
  tag?: string;
  folder?: string;
  lang?: string;
  pinnedOnly: boolean;
  terms: string[];
}

export interface VaultFacets {
  total: number;
  pinned: number;
  byKind: Record<SnippetKind, number>;
  folders: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
}

export const SNIPPET_KINDS: ReadonlyArray<{
  value: SnippetKind;
  label: string;
  short: string;
}> = [
  { value: "code", label: "Code", short: "CODE" },
  { value: "cli", label: "CLI Recipe", short: "CLI" },
  { value: "prompt", label: "AI Prompt", short: "PRMT" },
  { value: "sql", label: "SQL Query", short: "SQL" },
];

let idCounter = 0;

export function createId(prefix = "sn"): string {
  idCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${idCounter.toString(36)}${rand}`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "snippet";
}

export function cloneVault(vault: VaultDocument): VaultDocument {
  return JSON.parse(JSON.stringify(vault)) as VaultDocument;
}
