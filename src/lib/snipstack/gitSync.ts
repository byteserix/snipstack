import { exportObsidianMoc, exportSnippetToObsidianMd } from "./markdown";
import type { ObsidianConfig, Snippet, SnippetRevision, VaultDocument } from "./types";

export interface VaultFilePlanItem {
  path: string;
  content: string;
}

/**
 * Generates the canonical deterministic file layout for Git-backed SnipStack vaults.
 */
export function planVaultFileTree(
  vault: VaultDocument,
  obsidian?: ObsidianConfig
): VaultFilePlanItem[] {
  const rootFolder = obsidian?.rootFolder?.trim() || "SnipStack";
  const includeRelated = obsidian?.includeRelatedLinks ?? true;
  const files: VaultFilePlanItem[] = [];

  files.push({
    path: "vault.snipstack.json",
    content: JSON.stringify(vault, null, 2) + "\n",
  });

  files.push({
    path: "00-SnipStack-Index.md",
    content: exportObsidianMoc(vault, rootFolder),
  });

  files.push({
    path: ".gitignore",
    content: ".DS_Store\nThumbs.db\n*.tmp\n",
  });

  files.push({
    path: "README.md",
    content:
      `# ${vault.name}\n\nGit-synced **SnipStack** developer knowledge vault (${vault.snippets.length} snippets).\n\n` +
      `- Canonical backup: \`vault.snipstack.json\`\n` +
      `- Obsidian index: \`00-SnipStack-Index.md\`\n` +
      `- Notes directory: \`snippets/<folder>/<slug>.md\`\n`,
  });

  const sorted = [...vault.snippets].sort((a, b) => a.slug.localeCompare(b.slug));
  for (const snippet of sorted) {
    const folder = (snippet.folder || "general").replace(/^\/+|\/+$/g, "");
    const related = includeRelated
      ? sorted
          .filter(
            (o) =>
              o.id !== snippet.id &&
              (o.folder === snippet.folder || o.tags.some((t) => snippet.tags.includes(t)))
          )
          .slice(0, 5)
      : [];
    files.push({
      path: `snippets/${folder}/${snippet.slug}.md`,
      content: exportSnippetToObsidianMd(snippet, {
        relatedSnippets: related,
        includeFrontmatterV2: true,
        rootFolder,
      }),
    });
  }

  return files;
}

function mergeRevisions(
  a?: SnippetRevision[],
  b?: SnippetRevision[]
): SnippetRevision[] | undefined {
  const map = new Map<string, SnippetRevision>();
  for (const rev of [...(a ?? []), ...(b ?? [])]) {
    map.set(`${rev.version}:${rev.savedAt}`, rev);
  }
  if (map.size === 0) return undefined;
  return Array.from(map.values())
    .sort((x, y) => y.version - x.version || y.savedAt.localeCompare(x.savedAt))
    .slice(0, 30);
}

/**
 * Deterministic 2-way vault merge comparing updatedAt & version while preserving revision history from both sides.
 */
export function mergeVaultsByRevision(
  local: VaultDocument,
  remote: VaultDocument
): {
  merged: VaultDocument;
  added: number;
  updated: number;
  conflicts: Array<{ slug: string; kept: "local" | "remote" }>;
} {
  const bySlug = new Map<string, Snippet>(local.snippets.map((s) => [s.slug, { ...s }]));
  let added = 0;
  let updated = 0;
  const conflicts: Array<{ slug: string; kept: "local" | "remote" }> = [];

  for (const rem of remote.snippets) {
    const loc = bySlug.get(rem.slug);
    if (!loc) {
      bySlug.set(rem.slug, { ...rem });
      added += 1;
      continue;
    }
    if (loc.body === rem.body && loc.title === rem.title && loc.folder === rem.folder) {
      // Identical content — just merge revision histories & max usage
      bySlug.set(rem.slug, {
        ...loc,
        usageCount: Math.max(loc.usageCount, rem.usageCount),
        history: mergeRevisions(loc.history, rem.history),
      });
      continue;
    }

    const locVer = loc.version ?? 1;
    const remVer = rem.version ?? 1;
    const pickRemote =
      rem.updatedAt > loc.updatedAt || (rem.updatedAt === loc.updatedAt && remVer > locVer);

    if (pickRemote) {
      conflicts.push({ slug: rem.slug, kept: "remote" });
      updated += 1;
      bySlug.set(rem.slug, {
        ...rem,
        id: loc.id,
        history: mergeRevisions(loc.history, rem.history),
      });
    } else {
      conflicts.push({ slug: rem.slug, kept: "local" });
      bySlug.set(rem.slug, {
        ...loc,
        history: mergeRevisions(loc.history, rem.history),
      });
    }
  }

  const folders = Array.from(
    new Set([...(local.folders ?? []), ...(remote.folders ?? [])])
  ).sort();

  return {
    merged: {
      ...local,
      schemaVersion: "snipstack/v2",
      updatedAt: new Date().toISOString(),
      snippets: Array.from(bySlug.values()),
      folders,
    },
    added,
    updated,
    conflicts,
  };
}

export function buildGitSyncCommands(config: {
  repoDir: string;
  remoteUrl?: string;
  branch: string;
  vaultFile: string;
}): string[] {
  const dir = config.repoDir.trim() || "./snipstack-vault";
  const file = config.vaultFile.trim() || "vault.snipstack.json";
  const cmds = [
    `# 1. Initialize Git-backed vault folder`,
    `pnpm snipstack git-sync init "${dir}" --file "${file}"`,
  ];
  if (config.remoteUrl?.trim()) {
    cmds.push(`git -C "${dir}" remote add origin "${config.remoteUrl.trim()}"`);
  }
  cmds.push(
    `# 2. Check status & diffs`,
    `pnpm snipstack git-sync status "${dir}"`,
    `# 3. Export & commit local changes`,
    `pnpm snipstack git-sync push "${dir}" --file "${file}" --message "sync vault"`,
    `# 4. Pull remote updates & merge revisions`,
    `pnpm snipstack git-sync pull "${dir}" --file "${file}"`,
    `# Branch: ${config.branch.trim() || "main"}`
  );
  return cmds;
}
