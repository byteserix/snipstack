import { extractVariables } from "./template";
import type {
  AdvancedParsedQuery,
  ParsedQuery,
  SearchMatchResult,
  SearchMatchType,
  Snippet,
  SnippetKind,
  SortMode,
  VaultFacets,
} from "./types";

const VALID_KINDS = new Set<SnippetKind>(["code", "cli", "prompt", "sql"]);

/**
 * Legacy-compatible query parser (exact v1 return shape).
 */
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

/**
 * Full-text advanced parser supporting quoted phrases, multi-tag filters, exclusions, has:vars, has:history.
 */
export function parseAdvancedQuery(raw: string): AdvancedParsedQuery {
  const phrases: string[] = [];
  const stripped = raw.replace(/"([^"]+)"/g, (_, inner: string) => {
    const clean = inner.trim().toLowerCase();
    if (clean) phrases.push(clean);
    return " ";
  });

  const tokens = stripped.trim().split(/\s+/).filter(Boolean);
  const parsed: AdvancedParsedQuery = {
    pinnedOnly: false,
    terms: [],
    tags: [],
    phrases,
    excludeKinds: [],
    excludeTags: [],
    excludeFolders: [],
    excludeTerms: [],
  };

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower.startsWith("-kind:")) {
      const val = lower.slice(6) as SnippetKind;
      if (VALID_KINDS.has(val)) {
        parsed.excludeKinds.push(val);
        continue;
      }
    }
    if (lower.startsWith("-tag:")) {
      const val = lower.slice(5).trim();
      if (val) {
        parsed.excludeTags.push(val);
        continue;
      }
    }
    if (lower.startsWith("-folder:")) {
      const val = lower.slice(8).trim();
      if (val) {
        parsed.excludeFolders.push(val);
        continue;
      }
    }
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
        if (!parsed.tags.includes(val)) parsed.tags.push(val);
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
    if (lower === "has:vars" || lower === "has:variables") {
      parsed.hasVars = true;
      continue;
    }
    if (lower === "has:history") {
      parsed.hasHistory = true;
      continue;
    }
    if (lower.startsWith("-") && lower.length > 1) {
      parsed.excludeTerms.push(lower.slice(1));
      continue;
    }
    parsed.terms.push(lower);
  }

  return parsed;
}

function levenshteinBounded(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let minRow = curr[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < minRow) minRow = curr[j];
    }
    if (minRow > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }

  return prev[b.length];
}

function isSubsequence(needle: string, haystack: string): boolean {
  if (needle.length < 3) return false;
  let ni = 0;
  for (let hi = 0; hi < haystack.length && ni < needle.length; hi += 1) {
    if (needle[ni] === haystack[hi]) ni += 1;
  }
  return ni === needle.length;
}

/**
 * Computes fuzzy match score (>0 on match) combining exact substring, word prefix,
 * bounded Levenshtein distance (<=2 for terms >=4 chars), and ordered subsequence.
 */
export function fuzzyMatchScore(term: string, target: string): { score: number; fuzzy: boolean } {
  const t = term.toLowerCase();
  const h = target.toLowerCase();
  if (!t || !h) return { score: 0, fuzzy: false };

  if (h.includes(t)) {
    const isBoundary = new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(h);
    return { score: isBoundary ? 1.0 : 0.85, fuzzy: false };
  }

  // Word-level bounded Levenshtein edit distance for typos like "posgres" -> "postgres"
  const maxDist = t.length >= 6 ? 2 : t.length >= 4 ? 1 : 0;
  if (maxDist > 0) {
    const words = h.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    let bestDist = maxDist + 1;
    for (const w of words) {
      const d = levenshteinBounded(t, w, maxDist);
      if (d < bestDist) bestDist = d;
      if (d === 1) break;
    }
    if (bestDist <= maxDist) {
      return { score: bestDist === 1 ? 0.58 : 0.42, fuzzy: true };
    }
  }

  if (t.length >= 4 && h.length <= 48 && isSubsequence(t, h)) {
    return { score: 0.3, fuzzy: true };
  }

  return { score: 0, fuzzy: false };
}

function buildExcerpt(text: string, needle: string): string | undefined {
  const lower = text.toLowerCase();
  const idx = lower.indexOf(needle.toLowerCase());
  if (idx === -1) return undefined;
  const start = Math.max(0, idx - 24);
  const end = Math.min(text.length, idx + needle.length + 52);
  const snippet = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${snippet}${end < text.length ? "…" : ""}`;
}

export function searchSnippetsWithMeta(
  snippets: Snippet[],
  rawQuery: string,
  sort: SortMode = "pinned",
  options?: { fuzzy?: boolean }
): SearchMatchResult[] {
  const fuzzyEnabled = options?.fuzzy ?? true;
  const parsed = parseAdvancedQuery(rawQuery);
  const results: SearchMatchResult[] = [];

  for (const snippet of snippets) {
    // Hard filters
    if (parsed.kind && snippet.kind !== parsed.kind) continue;
    if (parsed.excludeKinds.includes(snippet.kind)) continue;
    if (parsed.pinnedOnly && !snippet.pinned) continue;
    if (parsed.folder) {
      const f = snippet.folder.toLowerCase();
      if (f !== parsed.folder && !f.startsWith(`${parsed.folder}/`)) continue;
    }
    if (
      parsed.excludeFolders.some((ef) => {
        const f = snippet.folder.toLowerCase();
        return f === ef || f.startsWith(`${ef}/`);
      })
    ) {
      continue;
    }
    if (parsed.lang && snippet.language.toLowerCase() !== parsed.lang) continue;

    const lowerTags = snippet.tags.map((t) => t.toLowerCase());
    if (parsed.tags.some((reqTag) => !lowerTags.includes(reqTag))) continue;
    if (parsed.excludeTags.some((exTag) => lowerTags.includes(exTag))) continue;

    if (parsed.hasVars && extractVariables(snippet.body).length === 0) continue;
    if (parsed.hasHistory && (!snippet.history || snippet.history.length === 0)) continue;

    const haystackAll = [
      snippet.title,
      snippet.slug,
      snippet.description,
      snippet.body,
      snippet.notes ?? "",
      lowerTags.join(" "),
      snippet.folder,
      snippet.language,
    ]
      .join("\n")
      .toLowerCase();

    if (parsed.excludeTerms.some((ex) => haystackAll.includes(ex))) continue;

    // Exact phrase matching
    let score = 0;
    let usedFuzzy = false;
    let usedPhrase = false;
    const matchedFieldsSet = new Set<string>();
    let excerpt: string | undefined;

    let phraseFailed = false;
    for (const phrase of parsed.phrases) {
      if (snippet.title.toLowerCase().includes(phrase)) {
        score += 10;
        matchedFieldsSet.add("title");
        excerpt = excerpt ?? buildExcerpt(snippet.title, phrase);
      } else if (snippet.description.toLowerCase().includes(phrase)) {
        score += 6;
        matchedFieldsSet.add("description");
        excerpt = excerpt ?? buildExcerpt(snippet.description, phrase);
      } else if (snippet.body.toLowerCase().includes(phrase)) {
        score += 5;
        matchedFieldsSet.add("body");
        excerpt = excerpt ?? buildExcerpt(snippet.body, phrase);
      } else if (snippet.notes && snippet.notes.toLowerCase().includes(phrase)) {
        score += 4;
        matchedFieldsSet.add("notes");
        excerpt = excerpt ?? buildExcerpt(snippet.notes, phrase);
      } else {
        phraseFailed = true;
        break;
      }
      usedPhrase = true;
    }
    if (phraseFailed) continue;

    // Term scoring with optional fuzzy fallback
    const fields: Array<{ key: string; text: string; weight: number }> = [
      { key: "title", text: snippet.title, weight: 6 },
      { key: "tags", text: lowerTags.join(" "), weight: 4.5 },
      { key: "slug", text: snippet.slug, weight: 4 },
      { key: "lang", text: snippet.language, weight: 3 },
      { key: "folder", text: snippet.folder, weight: 3 },
      { key: "description", text: snippet.description, weight: 2.2 },
      { key: "body", text: snippet.body, weight: 1.5 },
      { key: "notes", text: snippet.notes ?? "", weight: 1.4 },
    ];

    let termFailed = false;
    for (const term of parsed.terms) {
      let bestFieldScore = 0;
      let termUsedFuzzy = false;
      for (const f of fields) {
        if (!f.text) continue;
        const lowerField = f.text.toLowerCase();
        if (lowerField.includes(term)) {
          const exactScore = f.weight;
          score += exactScore;
          matchedFieldsSet.add(f.key);
          if (exactScore > bestFieldScore) bestFieldScore = exactScore;
          if (!excerpt && (f.key === "body" || f.key === "description" || f.key === "notes")) {
            excerpt = buildExcerpt(f.text, term);
          }
        } else if (fuzzyEnabled) {
          const fz = fuzzyMatchScore(term, f.text);
          if (fz.score > 0) {
            const weighted = f.weight * fz.score;
            if (weighted > bestFieldScore) {
              bestFieldScore = weighted;
              termUsedFuzzy = fz.fuzzy;
              matchedFieldsSet.add(f.key);
            }
          }
        }
      }
      if (bestFieldScore === 0) {
        termFailed = true;
        break;
      }
      if (termUsedFuzzy) {
        score += bestFieldScore;
        usedFuzzy = true;
      }
    }
    if (termFailed) continue;

    if (parsed.terms.length === 0 && parsed.phrases.length === 0) {
      score = 1;
    }

    let matchType: SearchMatchType = "filter";
    if (usedFuzzy) matchType = "fuzzy";
    else if (usedPhrase) matchType = "phrase";
    else if (parsed.terms.length > 0) matchType = "exact";

    results.push({
      snippet,
      score,
      matchType,
      matchedFields: Array.from(matchedFieldsSet),
      excerpt,
    });
  }

  results.sort((a, b) => {
    const hasQuery = parsed.terms.length > 0 || parsed.phrases.length > 0;
    if (hasQuery && b.score !== a.score) {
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
    if (a.snippet.pinned !== b.snippet.pinned) {
      return a.snippet.pinned ? -1 : 1;
    }
    return b.snippet.updatedAt.localeCompare(a.snippet.updatedAt);
  });

  return results;
}

export function searchSnippets(
  snippets: Snippet[],
  rawQuery: string,
  sort: SortMode = "pinned"
): Snippet[] {
  return searchSnippetsWithMeta(snippets, rawQuery, sort, { fuzzy: true }).map(
    (r) => r.snippet
  );
}

export function collectFacets(snippets: Snippet[], extraFolders: string[] = []): VaultFacets {
  const byKind: Record<SnippetKind, number> = {
    code: 0,
    cli: 0,
    prompt: 0,
    sql: 0,
  };
  const folderCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  let pinned = 0;

  for (const f of extraFolders) {
    const clean = f.trim();
    if (clean && !folderCounts.has(clean)) folderCounts.set(clean, 0);
  }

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
