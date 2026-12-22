export type SnippetKind = "code" | "cli" | "prompt" | "sql";

export type SortMode = "pinned" | "popular" | "alpha";

export type SnippetVariableType =
  | "text"
  | "number"
  | "email"
  | "url"
  | "regex"
  | "required"
  | "flag";

export type TemplateTransform =
  | "upper"
  | "lower"
  | "kebab"
  | "snake"
  | "camel"
  | "pascal"
  | "trim"
  | "quote";

export interface SnippetVariable {
  name: string;
  defaultValue?: string;
  choices?: string[];
  varType?: SnippetVariableType;
  pattern?: string;
  required?: boolean;
  transforms?: TemplateTransform[];
}

export interface SnippetRevision {
  version: number;
  title: string;
  body: string;
  language: string;
  folder: string;
  tags: string[];
  description: string;
  savedAt: string;
  message?: string;
}

export interface VaultAuditEvent {
  id: string;
  action:
    | "create"
    | "update"
    | "restore"
    | "delete"
    | "bulk"
    | "import"
    | "git-sync"
    | "folder"
    | "tag";
  snippetSlug?: string;
  summary: string;
  at: string;
}

export interface ObsidianConfig {
  vaultName: string;
  rootFolder: string;
  includeRelatedLinks: boolean;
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
  version?: number;
  history?: SnippetRevision[];
  notes?: string;
}

export interface VaultDocument {
  schemaVersion: "snipstack/v1" | "snipstack/v2";
  name: string;
  updatedAt: string;
  snippets: Snippet[];
  folders?: string[];
  changelog?: VaultAuditEvent[];
  obsidian?: ObsidianConfig;
}

export type TemplateToken =
  | { type: "text"; value: string }
  | {
      type: "var";
      raw: string;
      name: string;
      defaultValue?: string;
      choices?: string[];
      varType?: SnippetVariableType;
      pattern?: string;
      required?: boolean;
      transforms?: TemplateTransform[];
    }
  | {
      type: "builtin";
      raw: string;
      name: "date" | "iso" | "uuid";
    }
  | {
      type: "control";
      raw: string;
      directive: "if" | "unless" | "else" | "endif" | "endunless";
      condition?: string;
    };

export interface TemplateValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
  line?: number;
  variable?: string;
}

export interface TemplateValidationResult {
  valid: boolean;
  issues: TemplateValidationIssue[];
}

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

export interface AdvancedParsedQuery extends ParsedQuery {
  tags: string[];
  phrases: string[];
  excludeKinds: SnippetKind[];
  excludeTags: string[];
  excludeFolders: string[];
  excludeTerms: string[];
  hasVars?: boolean;
  hasHistory?: boolean;
}

export type SearchMatchType = "exact" | "phrase" | "fuzzy" | "filter";

export interface SearchMatchResult {
  snippet: Snippet;
  score: number;
  matchType: SearchMatchType;
  matchedFields: string[];
  excerpt?: string;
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

export const DEFAULT_OBSIDIAN_CONFIG: ObsidianConfig = {
  vaultName: "",
  rootFolder: "SnipStack",
  includeRelatedLinks: true,
};

let idCounter = 0;

export function createId(prefix = "sn"): string {
  idCounter += 1;
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${idCounter.toString(36)}${rand}`;
}

export function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "snippet"
  );
}

export function cloneVault(vault: VaultDocument): VaultDocument {
  return JSON.parse(JSON.stringify(vault)) as VaultDocument;
}
