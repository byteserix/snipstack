import type {
  ParsedQuery,
  Snippet,
  SnippetKind,
  SortMode,
  VaultFacets,
} from "./types";

const VALID_KINDS = new Set<SnippetKind>(["code", "cli", "prompt", "sql"]);

export function parseSearchQuery(raw: string): ParsedQuery {
  const tokens = raw.trim().split(/\s+/).filter(Boolean);
  const parsed: ParsedQuery = {
    pinnedOnly: false,
    terms: [],
  };

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower.startsWith("kind:")) {
      const val = lower.slice(5) as SnippetKind;
      if (VALID_KINDS.has(val)) {
        parsed.kind = val;
        continue;
      }
    }
    if (lower.startsWith("tag:")) {
      const val = lower.slice(4).trim();
      if (val) {
        parsed.tag = val;
        continue;
      }
    }
    if (lower.startsWith("folder:")) {
      const val = lower.slice(7).trim();
      if (val) {
        parsed.folder = val;
        continue;
      }
    }
    if (lower.startsWith("lang:")) {
      const val = lower.slice(5).trim();
      if (val) {
        parsed.lang = val;
        continue;
      }
    }
    if (lower === "is:pinned" || lower === "pinned:true") {
      parsed.pinnedOnly = true;
      continue;
    }
    parsed.terms.push(lower);
  }

  return parsed;
}

function scoreSnippet(snippet: Snippet, terms: string[]): number {
  if (terms.length === 0) return 1;

  const title = snippet.title.toLowerCase();
  const slug = snippet.slug.toLowerCase();
  const tags = snippet.tags.map((t) => t.toLowerCase()).join(" ");
  const desc = snippet.description.toLowerCase();
  const body = snippet.body.toLowerCase();
  const lang = snippet.language.toLowerCase();
  const folder = snippet.folder.toLowerCase();

  let score = 0;
  for (const term of terms) {
    let matched = false;
    if (title.includes(term)) {
      score += 6;
      matched = true;
    }
    if (tags.includes(term)) {
      score += 4;
      matched = true;
    }
    if (slug.includes(term)) {
      score += 4;
      matched = true;
    }
    if (lang.includes(term) || folder.includes(term)) {
      score += 3;
      matched = true;
    }
    if (desc.includes(term)) {
      score += 2;
      matched = true;
    }
    if (body.includes(term)) {
      score += 1;
      matched = true;
    }
    if (!matched) return 0;
  }

  return score;
}

export function searchSnippets(
  snippets: Snippet[],
  rawQuery: string,
  sort: SortMode = "pinned"
): Snippet[] {
  const parsed = parseSearchQuery(rawQuery);
  const scored: Array<{ snippet: Snippet; score: number }> = [];

  for (const snippet of snippets) {
    if (parsed.kind && snippet.kind !== parsed.kind) continue;
    if (parsed.pinnedOnly && !snippet.pinned) continue;
    if (parsed.folder && snippet.folder.toLowerCase() !== parsed.folder) continue;
    if (parsed.lang && snippet.language.toLowerCase() !== parsed.lang) continue;
    if (
      parsed.tag &&
      !snippet.tags.some((t) => t.toLowerCase() === parsed.tag)
    ) {
      continue;
    }

    const score = scoreSnippet(snippet, parsed.terms);
    if (score > 0) {
      scored.push({ snippet, score });
    }
  }

  scored.sort((a, b) => {
    if (parsed.terms.length > 0 && b.score !== a.score) {
      return b.score - a.score;
    }
    if (sort === "alpha") {
      return a.snippet.title.localeCompare(b.snippet.title);
    }
    if (sort === "popular") {
      const diff = b.snippet.usageCount - a.snippet.usageCount;
      if (diff !== 0) return diff;
      return a.snippet.title.localeCompare(b.snippet.title);
    }
    // Default: pinned first, then most recently updated
    if (a.snippet.pinned !== b.snippet.pinned) {
      return a.snippet.pinned ? -1 : 1;
    }
    return b.snippet.updatedAt.localeCompare(a.snippet.updatedAt);
  });

  return scored.map((s) => s.snippet);
}

export function collectFacets(snippets: Snippet[]): VaultFacets {
  const byKind: Record<SnippetKind, number> = {
    code: 0,
    cli: 0,
    prompt: 0,
    sql: 0,
  };
  const folderCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  let pinned = 0;

  for (const s of snippets) {
    byKind[s.kind] = (byKind[s.kind] ?? 0) + 1;
    if (s.pinned) pinned += 1;
    if (s.folder) {
      folderCounts.set(s.folder, (folderCounts.get(s.folder) ?? 0) + 1);
    }
    for (const tag of s.tags) {
      const key = tag.trim().toLowerCase();
      if (key) tagCounts.set(key, (tagCounts.get(key) ?? 0) + 1);
    }
  }

  return {
    total: snippets.length,
    pinned,
    byKind,
    folders: Array.from(folderCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    tags: Array.from(tagCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
  };
}
