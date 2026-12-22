"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { createStarterVault } from "@/lib/snipstack/presets";
import type { SharePack } from "@/lib/snipstack/share";
import {
  cloneVault,
  createId,
  DEFAULT_OBSIDIAN_CONFIG,
  slugify,
  type ObsidianConfig,
  type Snippet,
  type SnippetKind,
  type SnippetRevision,
  type VaultAuditEvent,
  type VaultDocument,
} from "@/lib/snipstack/types";

const STORAGE_KEY = "snipstack:vault:v1";
const MAX_REVISIONS = 30;
const MAX_CHANGELOG = 80;
const AUTO_REV_INTERVAL_MS = 30_000;

export type BulkAction =
  | { type: "move-folder"; folder: string }
  | { type: "add-tag"; tag: string }
  | { type: "remove-tag"; tag: string }
  | { type: "pin"; pinned: boolean }
  | { type: "delete" };

interface VaultStoreValue {
  vault: VaultDocument;
  selectedId: string | null;
  hydrated: boolean;
  setSelectedId: (id: string | null) => void;
  createSnippet: (initial?: Partial<Pick<Snippet, "kind" | "folder" | "language">>) => string;
  updateSnippet: (
    id: string,
    patch: Partial<Omit<Snippet, "id">>,
    options?: { recordRevision?: boolean; message?: string }
  ) => void;
  saveRevision: (id: string, message?: string) => void;
  restoreRevision: (id: string, version: number) => boolean;
  deleteSnippet: (id: string) => void;
  duplicateSnippet: (id: string) => string | null;
  togglePin: (id: string) => void;
  recordUsage: (id: string) => void;
  createFolder: (name: string) => void;
  renameFolder: (oldName: string, newName: string) => void;
  deleteFolder: (name: string, moveTo?: string) => void;
  renameTag: (oldTag: string, newTag: string) => void;
  mergeTags: (sourceTag: string, targetTag: string) => void;
  deleteTag: (tag: string) => void;
  bulkUpdateSnippets: (ids: string[], action: BulkAction) => number;
  updateObsidianConfig: (patch: Partial<ObsidianConfig>) => void;
  importSnippets: (snippets: Snippet[], mode: "merge" | "replace", sourceLabel?: string) => number;
  importSharePack: (pack: SharePack, mode?: "merge" | "replace") => number;
  resetToStarter: () => void;
}

const VaultStoreContext = createContext<VaultStoreValue | null>(null);

function makeRevision(snippet: Snippet, message?: string): SnippetRevision {
  return {
    version: snippet.version ?? 1,
    title: snippet.title,
    body: snippet.body,
    language: snippet.language,
    folder: snippet.folder,
    tags: [...snippet.tags],
    description: snippet.description,
    savedAt: new Date().toISOString(),
    ...(message?.trim() ? { message: message.trim() } : {}),
  };
}

function appendAudit(
  draft: VaultDocument,
  action: VaultAuditEvent["action"],
  summary: string,
  snippetSlug?: string
) {
  const evt: VaultAuditEvent = {
    id: createId("ev"),
    action,
    summary,
    at: new Date().toISOString(),
    ...(snippetSlug ? { snippetSlug } : {}),
  };
  draft.changelog = [evt, ...(draft.changelog ?? [])].slice(0, MAX_CHANGELOG);
}

function normalizeVault(raw: VaultDocument): VaultDocument {
  return {
    ...raw,
    schemaVersion: raw.schemaVersion === "snipstack/v2" ? "snipstack/v2" : "snipstack/v1",
    folders: Array.isArray(raw.folders) ? raw.folders : [],
    changelog: Array.isArray(raw.changelog) ? raw.changelog : [],
    obsidian: {
      ...DEFAULT_OBSIDIAN_CONFIG,
      ...(raw.obsidian ?? {}),
    },
    snippets: raw.snippets.map((s) => ({
      ...s,
      tags: Array.isArray(s.tags) ? s.tags : [],
      version: s.version ?? 1,
      history: Array.isArray(s.history) ? s.history : [],
    })),
  };
}

export function VaultStoreProvider({ children }: { children: ReactNode }) {
  const [vault, setVault] = useState<VaultDocument>(() => normalizeVault(createStarterVault()));
  const [selectedId, setSelectedId] = useState<string | null>("sn_kill_port");
  const [hydrated, setHydrated] = useState(false);

  // Hydrate strictly inside useEffect to prevent SSR mismatch.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VaultDocument;
        if (
          (parsed?.schemaVersion === "snipstack/v1" ||
            parsed?.schemaVersion === "snipstack/v2") &&
          Array.isArray(parsed.snippets)
        ) {
          const normalized = normalizeVault(parsed);
          setVault(normalized);
          setSelectedId(normalized.snippets[0]?.id ?? null);
        }
      }
    } catch {
      // Ignore corrupt storage
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(vault));
    } catch {
      // Ignore quota errors
    }
  }, [vault, hydrated]);

  const mutate = useCallback((fn: (draft: VaultDocument) => VaultDocument) => {
    setVault((prev) => {
      const next = fn(cloneVault(prev));
      next.updatedAt = new Date().toISOString();
      return next;
    });
  }, []);

  const createSnippet = useCallback(
    (initial?: Partial<Pick<Snippet, "kind" | "folder" | "language">>) => {
      const id = createId("sn");
      const kind: SnippetKind = initial?.kind ?? "cli";
      const language =
        initial?.language ??
        (kind === "cli"
          ? "bash"
          : kind === "sql"
            ? "sql"
            : kind === "prompt"
              ? "markdown"
              : "typescript");
      const folder = initial?.folder ?? "scratch";
      const snippet: Snippet = {
        id,
        slug: `untitled-${id.slice(-4)}`,
        title: "Untitled Snippet",
        kind,
        language,
        folder,
        tags: ["draft"],
        description: "Reusable template with {{variable=default}} placeholders.",
        body:
          kind === "cli"
            ? 'echo "Hello {{name=world}}"'
            : kind === "sql"
              ? "SELECT * FROM {{table}} LIMIT {{limit:number=25}};"
              : kind === "prompt"
                ? "Summarize {{topic}} in {{tone|concise bullet points|technical prose}}."
                : 'export const greet = (name = "{{name=world}}") => `Hello, ${name}`;',
        pinned: false,
        usageCount: 0,
        updatedAt: new Date().toISOString(),
        version: 1,
        history: [],
      };
      mutate((draft) => {
        draft.snippets.unshift(snippet);
        if (folder && !(draft.folders ?? []).includes(folder)) {
          draft.folders = [...(draft.folders ?? []), folder];
        }
        appendAudit(draft, "create", `Created "${snippet.title}"`, snippet.slug);
        return draft;
      });
      setSelectedId(id);
      return id;
    },
    [mutate]
  );

  const updateSnippet = useCallback(
    (
      id: string,
      patch: Partial<Omit<Snippet, "id">>,
      options?: { recordRevision?: boolean; message?: string }
    ) => {
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (!target) return draft;

        const substantiveChange =
          (patch.body !== undefined && patch.body !== target.body) ||
          (patch.title !== undefined && patch.title !== target.title);

        const lastRev = target.history?.[0];
        const msSinceLast = lastRev
          ? Date.now() - new Date(lastRev.savedAt).getTime()
          : Infinity;

        if (
          options?.recordRevision ||
          (substantiveChange && msSinceLast > AUTO_REV_INTERVAL_MS)
        ) {
          const rev = makeRevision(target, options?.message ?? "Auto snapshot");
          target.history = [rev, ...(target.history ?? [])].slice(0, MAX_REVISIONS);
          target.version = (target.version ?? 1) + 1;
          appendAudit(
            draft,
            "update",
            `Updated "${target.title}" (v${target.version})`,
            target.slug
          );
        }

        Object.assign(target, patch);
        if (patch.title && !patch.slug) {
          target.slug = slugify(patch.title);
        }
        if (patch.folder && !(draft.folders ?? []).includes(patch.folder)) {
          draft.folders = [...(draft.folders ?? []), patch.folder];
        }
        target.updatedAt = new Date().toISOString();
        return draft;
      });
    },
    [mutate]
  );

  const saveRevision = useCallback(
    (id: string, message?: string) => {
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (!target) return draft;
        const rev = makeRevision(target, message || "Manual snapshot");
        target.history = [rev, ...(target.history ?? [])].slice(0, MAX_REVISIONS);
        target.version = (target.version ?? 1) + 1;
        target.updatedAt = new Date().toISOString();
        appendAudit(
          draft,
          "update",
          `Saved snapshot v${rev.version} for "${target.title}"`,
          target.slug
        );
        return draft;
      });
    },
    [mutate]
  );

  const restoreRevision = useCallback(
    (id: string, version: number) => {
      let ok = false;
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (!target) return draft;
        const rev = (target.history ?? []).find((r) => r.version === version);
        if (!rev) return draft;

        // Snapshot current state before restoring
        const currentBackup = makeRevision(target, `Before restore to v${version}`);
        target.history = [currentBackup, ...(target.history ?? [])].slice(0, MAX_REVISIONS);
        target.title = rev.title;
        target.body = rev.body;
        target.language = rev.language;
        target.folder = rev.folder;
        target.tags = [...rev.tags];
        target.description = rev.description;
        target.version = (target.version ?? 1) + 1;
        target.updatedAt = new Date().toISOString();
        appendAudit(
          draft,
          "restore",
          `Restored "${target.title}" to v${version} (now v${target.version})`,
          target.slug
        );
        ok = true;
        return draft;
      });
      return ok;
    },
    [mutate]
  );

  const deleteSnippet = useCallback(
    (id: string) => {
      let nextSelected: string | null = null;
      setVault((prev) => {
        const target = prev.snippets.find((s) => s.id === id);
        const remaining = prev.snippets.filter((s) => s.id !== id);
        nextSelected = selectedId === id ? remaining[0]?.id ?? null : selectedId;
        const draft = cloneVault(prev);
        draft.snippets = remaining;
        draft.updatedAt = new Date().toISOString();
        if (target) {
          appendAudit(draft, "delete", `Deleted "${target.title}"`, target.slug);
        }
        return draft;
      });
      setSelectedId((prev) => (prev === id ? nextSelected : prev));
    },
    [selectedId]
  );

  const duplicateSnippet = useCallback(
    (id: string) => {
      const source = vault.snippets.find((s) => s.id === id);
      if (!source) return null;
      const newId = createId("sn");
      const copy: Snippet = {
        ...source,
        id: newId,
        title: `${source.title} (Copy)`,
        slug: `${source.slug}-copy-${newId.slice(-3)}`,
        pinned: false,
        usageCount: 0,
        tags: [...source.tags],
        version: 1,
        history: [],
        updatedAt: new Date().toISOString(),
      };
      mutate((draft) => {
        draft.snippets.unshift(copy);
        appendAudit(draft, "create", `Duplicated "${source.title}"`, copy.slug);
        return draft;
      });
      setSelectedId(newId);
      return newId;
    },
    [mutate, vault.snippets]
  );

  const togglePin = useCallback(
    (id: string) => {
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (target) target.pinned = !target.pinned;
        return draft;
      });
    },
    [mutate]
  );

  const recordUsage = useCallback(
    (id: string) => {
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (target) {
          target.usageCount += 1;
          target.updatedAt = new Date().toISOString();
        }
        return draft;
      });
    },
    [mutate]
  );

  const createFolder = useCallback(
    (name: string) => {
      const clean = name.trim().replace(/^\/+|\/+$/g, "");
      if (!clean) return;
      mutate((draft) => {
        const set = new Set(draft.folders ?? []);
        if (!set.has(clean)) {
          set.add(clean);
          draft.folders = Array.from(set).sort();
          appendAudit(draft, "folder", `Created folder "${clean}"`);
        }
        return draft;
      });
    },
    [mutate]
  );

  const renameFolder = useCallback(
    (oldName: string, newName: string) => {
      const cleanOld = oldName.trim().replace(/^\/+|\/+$/g, "");
      const cleanNew = newName.trim().replace(/^\/+|\/+$/g, "");
      if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;
      mutate((draft) => {
        let moved = 0;
        for (const s of draft.snippets) {
          if (s.folder === cleanOld) {
            s.folder = cleanNew;
            moved += 1;
          } else if (s.folder.startsWith(`${cleanOld}/`)) {
            s.folder = cleanNew + s.folder.slice(cleanOld.length);
            moved += 1;
          }
        }
        draft.folders = Array.from(
          new Set(
            (draft.folders ?? []).map((f) =>
              f === cleanOld
                ? cleanNew
                : f.startsWith(`${cleanOld}/`)
                  ? cleanNew + f.slice(cleanOld.length)
                  : f
            )
          )
        ).sort();
        appendAudit(draft, "folder", `Renamed folder "${cleanOld}" → "${cleanNew}" (${moved})`);
        return draft;
      });
    },
    [mutate]
  );

  const deleteFolder = useCallback(
    (name: string, moveTo = "general") => {
      const clean = name.trim();
      if (!clean) return;
      mutate((draft) => {
        let moved = 0;
        for (const s of draft.snippets) {
          if (s.folder === clean || s.folder.startsWith(`${clean}/`)) {
            s.folder = moveTo;
            moved += 1;
          }
        }
        draft.folders = (draft.folders ?? []).filter(
          (f) => f !== clean && !f.startsWith(`${clean}/`)
        );
        appendAudit(draft, "folder", `Removed folder "${clean}" (moved ${moved} to "${moveTo}")`);
        return draft;
      });
    },
    [mutate]
  );

  const renameTag = useCallback(
    (oldTag: string, newTag: string) => {
      const a = oldTag.trim().toLowerCase();
      const b = newTag.trim().toLowerCase();
      if (!a || !b || a === b) return;
      mutate((draft) => {
        let updated = 0;
        for (const s of draft.snippets) {
          if (s.tags.some((t) => t.toLowerCase() === a)) {
            s.tags = Array.from(
              new Set(s.tags.map((t) => (t.toLowerCase() === a ? b : t.toLowerCase())))
            );
            updated += 1;
          }
        }
        appendAudit(draft, "tag", `Renamed tag #${a} → #${b} (${updated})`);
        return draft;
      });
    },
    [mutate]
  );

  const mergeTags = useCallback(
    (sourceTag: string, targetTag: string) => {
      renameTag(sourceTag, targetTag);
    },
    [renameTag]
  );

  const deleteTag = useCallback(
    (tag: string) => {
      const a = tag.trim().toLowerCase();
      if (!a) return;
      mutate((draft) => {
        let removed = 0;
        for (const s of draft.snippets) {
          const next = s.tags.filter((t) => t.toLowerCase() !== a);
          if (next.length !== s.tags.length) {
            s.tags = next;
            removed += 1;
          }
        }
        appendAudit(draft, "tag", `Deleted tag #${a} from ${removed} snippet(s)`);
        return draft;
      });
    },
    [mutate]
  );

  const bulkUpdateSnippets = useCallback(
    (ids: string[], action: BulkAction) => {
      const idSet = new Set(ids);
      if (idSet.size === 0) return 0;
      let count = 0;
      mutate((draft) => {
        if (action.type === "delete") {
          const before = draft.snippets.length;
          draft.snippets = draft.snippets.filter((s) => !idSet.has(s.id));
          count = before - draft.snippets.length;
          appendAudit(draft, "bulk", `Deleted ${count} selected snippet(s)`);
          return draft;
        }
        for (const s of draft.snippets) {
          if (!idSet.has(s.id)) continue;
          if (action.type === "move-folder") {
            s.folder = action.folder.trim() || "general";
            if (!(draft.folders ?? []).includes(s.folder)) {
              draft.folders = [...(draft.folders ?? []), s.folder];
            }
          } else if (action.type === "add-tag") {
            const t = action.tag.trim().toLowerCase();
            if (t && !s.tags.some((x) => x.toLowerCase() === t)) s.tags.push(t);
          } else if (action.type === "remove-tag") {
            const t = action.tag.trim().toLowerCase();
            s.tags = s.tags.filter((x) => x.toLowerCase() !== t);
          } else if (action.type === "pin") {
            s.pinned = action.pinned;
          }
          s.updatedAt = new Date().toISOString();
          count += 1;
        }
        const label =
          action.type === "move-folder"
            ? `Moved ${count} snippet(s) to "${action.folder}"`
            : action.type === "add-tag"
              ? `Added #${action.tag} to ${count} snippet(s)`
              : action.type === "remove-tag"
                ? `Removed #${action.tag} from ${count} snippet(s)`
                : `${action.pinned ? "Pinned" : "Unpinned"} ${count} snippet(s)`;
        appendAudit(draft, "bulk", label);
        return draft;
      });
      if (action.type === "delete" && selectedId && idSet.has(selectedId)) {
        setSelectedId(null);
      }
      return count;
    },
    [mutate, selectedId]
  );

  const updateObsidianConfig = useCallback(
    (patch: Partial<ObsidianConfig>) => {
      mutate((draft) => {
        draft.obsidian = {
          ...DEFAULT_OBSIDIAN_CONFIG,
          ...(draft.obsidian ?? {}),
          ...patch,
        };
        return draft;
      });
    },
    [mutate]
  );

  const importSnippets = useCallback(
    (incoming: Snippet[], mode: "merge" | "replace", sourceLabel?: string) => {
      let count = 0;
      mutate((draft) => {
        const normalized = incoming.map((s) => ({
          ...s,
          id: s.id || createId("sn"),
          slug: s.slug || slugify(s.title),
          tags: Array.isArray(s.tags) ? [...s.tags] : [],
          version: s.version ?? 1,
          history: Array.isArray(s.history) ? s.history : [],
          updatedAt: s.updatedAt || new Date().toISOString(),
        }));
        count = normalized.length;

        if (mode === "replace") {
          draft.snippets = normalized;
        } else {
          const bySlug = new Map(draft.snippets.map((s) => [s.slug, s]));
          for (const item of normalized) {
            if (bySlug.has(item.slug)) {
              const existing = bySlug.get(item.slug)!;
              Object.assign(existing, { ...item, id: existing.id });
            } else {
              draft.snippets.unshift(item);
            }
          }
        }
        appendAudit(
          draft,
          "import",
          `Imported ${count} snippet(s) (${mode})${sourceLabel ? ` from ${sourceLabel}` : ""}`
        );
        return draft;
      });
      if (incoming[0]?.id) {
        setSelectedId(incoming[0].id);
      }
      return count;
    },
    [mutate]
  );

  const importSharePack = useCallback(
    (pack: SharePack, mode: "merge" | "replace" = "merge") => {
      return importSnippets(pack.snippets, mode, `share pack "${pack.collectionName}"`);
    },
    [importSnippets]
  );

  const resetToStarter = useCallback(() => {
    const fresh = normalizeVault(createStarterVault());
    setVault(fresh);
    setSelectedId(fresh.snippets[0]?.id ?? null);
  }, []);

  return (
    <VaultStoreContext.Provider
      value={{
        vault,
        selectedId,
        hydrated,
        setSelectedId,
        createSnippet,
        updateSnippet,
        saveRevision,
        restoreRevision,
        deleteSnippet,
        duplicateSnippet,
        togglePin,
        recordUsage,
        createFolder,
        renameFolder,
        deleteFolder,
        renameTag,
        mergeTags,
        deleteTag,
        bulkUpdateSnippets,
        updateObsidianConfig,
        importSnippets,
        importSharePack,
        resetToStarter,
      }}
    >
      {children}
    </VaultStoreContext.Provider>
  );
}

export function useVaultStore() {
  const ctx = useContext(VaultStoreContext);
  if (!ctx) {
    throw new Error("useVaultStore must be used inside VaultStoreProvider");
  }
  return ctx;
}
