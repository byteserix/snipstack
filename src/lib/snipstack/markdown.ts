import { extractVariables } from "./template";
import { createId, slugify, type Snippet, type SnippetKind, type VaultDocument } from "./types";

const VALID_KINDS = new Set<SnippetKind>(["code", "cli", "prompt", "sql"]);

export function exportSnippetToObsidianMd(snippet: Snippet): string {
  const vars = extractVariables(snippet.body);
  const tagLines =
    snippet.tags.length > 0
      ? `tags:\n${snippet.tags.map((t) => `  - ${t}`).join("\n")}`
      : "tags: []";

  const lines: string[] = [
    "---",
    `title: "${snippet.title.replace(/"/g, '\\"')}"`,
    `slug: ${snippet.slug}`,
    `kind: ${snippet.kind}`,
    `language: ${snippet.language}`,
    `folder: ${snippet.folder}`,
    `pinned: ${snippet.pinned ? "true" : "false"}`,
    `updated: ${snippet.updatedAt.slice(0, 10)}`,
    tagLines,
    "---",
    "",
    `# ${snippet.title}`,
    "",
  ];

  if (snippet.description.trim()) {
    lines.push(snippet.description.trim(), "");
  }

  if (vars.length > 0) {
    lines.push("## Variables", "");
    lines.push("| Variable | Default | Choices |");
    lines.push("| :--- | :--- | :--- |");
    for (const v of vars) {
      const def = v.defaultValue ? `\`${v.defaultValue}\`` : "—";
      const ch = v.choices ? v.choices.map((c) => `\`${c}\``).join(", ") : "—";
      lines.push(`| \`${v.name}\` | ${def} | ${ch} |`);
    }
    lines.push("");
  }

  lines.push(`\`\`\`${snippet.language}`);
  lines.push(snippet.body);
  lines.push("```", "");

  return lines.join("\n");
}

export function exportVaultToMarkdownBundle(vault: VaultDocument): string {
  const header = [
    `# ${vault.name}`,
    "",
    `> Exported from SnipStack (\`${vault.schemaVersion}\`) · ${vault.snippets.length} snippets · ${vault.updatedAt.slice(0, 10)}`,
    "",
    "---",
    "",
  ].join("\n");

  const sections = vault.snippets.map((snippet) => {
    const meta = `\`${snippet.kind}\` · \`${snippet.language}\` · \`${snippet.folder}\`${snippet.tags.length ? ` · ${snippet.tags.map((t) => `#${t}`).join(" ")}` : ""}`;
    return [
      `## ${snippet.title}`,
      "",
      meta,
      "",
      snippet.description.trim(),
      "",
      `\`\`\`${snippet.language}`,
      snippet.body,
      "```",
      "",
    ]
      .filter((line, idx, arr) => !(line === "" && arr[idx - 1] === ""))
      .join("\n");
  });

  return header + sections.join("\n---\n\n");
}

function parseSimpleFrontmatter(raw: string): {
  meta: Record<string, string | string[]>;
  body: string;
} {
  if (!raw.startsWith("---")) {
    return { meta: {}, body: raw };
  }
  const end = raw.indexOf("\n---", 3);
  if (end === -1) {
    return { meta: {}, body: raw };
  }

  const block = raw.slice(3, end).trim();
  const rest = raw.slice(end + 4).replace(/^\r?\n/, "");
  const meta: Record<string, string | string[]> = {};
  let currentListKey: string | null = null;

  for (const line of block.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("- ") && currentListKey) {
      const existing = meta[currentListKey];
      const item = trimmed.slice(2).trim().replace(/^["']|["']$/g, "");
      if (Array.isArray(existing)) {
        existing.push(item);
      } else {
        meta[currentListKey] = [item];
      }
      continue;
    }

    currentListKey = null;
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) continue;

    const key = line.slice(0, colonIdx).trim().toLowerCase();
    const val = line.slice(colonIdx + 1).trim();

    if (!val) {
      meta[key] = [];
      currentListKey = key;
    } else if (val.startsWith("[") && val.endsWith("]")) {
      meta[key] = val
        .slice(1, -1)
        .split(",")
        .map((p) => p.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    } else {
      meta[key] = val.replace(/^["']|["']$/g, "");
    }
  }

  return { meta, body: rest };
}

export function parseMarkdownSnippet(markdown: string): Snippet | null {
  if (!markdown.trim()) return null;

  const { meta, body } = parseSimpleFrontmatter(markdown.trim());

  // Extract first fenced code block if present
  const fenceMatch = body.match(/```([a-zA-Z0-9_+-]*)\r?\n([\s\S]*?)```/);
  const snippetBody = fenceMatch ? fenceMatch[2].replace(/\r?\n$/, "") : body.trim();
  const fencedLang = fenceMatch?.[1]?.trim();

  // Extract heading as fallback title
  const headingMatch = body.match(/^#\s+(.+)$/m);
  const metaTitle = typeof meta.title === "string" ? meta.title : "";
  const title = metaTitle || headingMatch?.[1]?.trim() || "Imported Snippet";

  const rawKind = typeof meta.kind === "string" ? meta.kind.toLowerCase() : "";
  const kind: SnippetKind = VALID_KINDS.has(rawKind as SnippetKind)
    ? (rawKind as SnippetKind)
    : fencedLang === "sql"
      ? "sql"
      : fencedLang === "bash" || fencedLang === "sh" || fencedLang === "zsh"
        ? "cli"
        : fencedLang === "markdown" || fencedLang === "text"
          ? "prompt"
          : "code";

  const language =
    (typeof meta.language === "string" && meta.language) ||
    fencedLang ||
    (kind === "cli" ? "bash" : kind === "sql" ? "sql" : kind === "prompt" ? "markdown" : "typescript");

  const folder =
    (typeof meta.folder === "string" && meta.folder) || "imported";

  const tags = Array.isArray(meta.tags)
    ? meta.tags.map((t) => t.toLowerCase()).filter(Boolean)
    : typeof meta.tags === "string"
      ? meta.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean)
      : [];

  // Pull first plain paragraph between H1 and code fence as description
  let description = "";
  const beforeFence = fenceMatch ? body.slice(0, fenceMatch.index) : "";
  const descLines = beforeFence
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("|") && !l.startsWith(">"));
  if (descLines.length > 0) {
    description = descLines.slice(0, 2).join(" ");
  }

  return {
    id: createId("sn"),
    slug: typeof meta.slug === "string" && meta.slug ? meta.slug : slugify(title),
    title,
    kind,
    language,
    folder,
    tags,
    description,
    body: snippetBody,
    pinned: meta.pinned === "true",
    usageCount: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function buildObsidianUri(snippet: Snippet, vaultName?: string): string {
  const md = exportSnippetToObsidianMd(snippet);
  const params = new URLSearchParams();
  if (vaultName?.trim()) {
    params.set("vault", vaultName.trim());
  }
  params.set("name", `SnipStack/${snippet.slug}`);
  params.set("content", md);
  return `obsidian://new?${params.toString()}`;
}
