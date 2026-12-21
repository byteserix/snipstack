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
import {
  cloneVault,
  createId,
  slugify,
  type Snippet,
  type SnippetKind,
  type VaultDocument,
} from "@/lib/snipstack/types";

const STORAGE_KEY = "snipstack:vault:v1";

interface VaultStoreValue {
  vault: VaultDocument;
  selectedId: string | null;
  hydrated: boolean;
  setSelectedId: (id: string | null) => void;
  createSnippet: (initial?: Partial<Pick<Snippet, "kind" | "folder" | "language">>) => string;
  updateSnippet: (id: string, patch: Partial<Omit<Snippet, "id">>) => void;
  deleteSnippet: (id: string) => void;
  duplicateSnippet: (id: string) => string | null;
  togglePin: (id: string) => void;
  recordUsage: (id: string) => void;
  importSnippets: (snippets: Snippet[], mode: "merge" | "replace") => number;
  resetToStarter: () => void;
}

const VaultStoreContext = createContext<VaultStoreValue | null>(null);

export function VaultStoreProvider({ children }: { children: ReactNode }) {
  const [vault, setVault] = useState<VaultDocument>(() => createStarterVault());
  const [selectedId, setSelectedId] = useState<string | null>("sn_kill_port");
  const [hydrated, setHydrated] = useState(false);

  // Hydrate strictly inside useEffect to prevent SSR mismatch.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as VaultDocument;
        if (
          parsed?.schemaVersion === "snipstack/v1" &&
          Array.isArray(parsed.snippets)
        ) {
          setVault(parsed);
          setSelectedId(parsed.snippets[0]?.id ?? null);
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
              ? "SELECT * FROM {{table}} LIMIT {{limit=25}};"
              : kind === "prompt"
                ? "Summarize {{topic}} in {{tone|concise bullet points|technical prose}}."
                : 'export const greet = (name = "{{name=world}}") => `Hello, ${name}`;',
        pinned: false,
        usageCount: 0,
        updatedAt: new Date().toISOString(),
      };
      mutate((draft) => {
        draft.snippets.unshift(snippet);
        return draft;
      });
      setSelectedId(id);
      return id;
    },
    [mutate]
  );

  const updateSnippet = useCallback(
    (id: string, patch: Partial<Omit<Snippet, "id">>) => {
      mutate((draft) => {
        const target = draft.snippets.find((s) => s.id === id);
        if (!target) return draft;
        Object.assign(target, patch);
        if (patch.title && !patch.slug) {
          target.slug = slugify(patch.title);
        }
        target.updatedAt = new Date().toISOString();
        return draft;
      });
    },
    [mutate]
  );

  const deleteSnippet = useCallback(
    (id: string) => {
      let nextSelected: string | null = null;
      setVault((prev) => {
        const remaining = prev.snippets.filter((s) => s.id !== id);
        if (selectedId === id) {
          nextSelected = remaining[0]?.id ?? null;
        } else {
          nextSelected = selectedId;
        }
        return {
          ...prev,
          updatedAt: new Date().toISOString(),
          snippets: remaining,
        };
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
        updatedAt: new Date().toISOString(),
      };
      mutate((draft) => {
        draft.snippets.unshift(copy);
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

  const importSnippets = useCallback(
    (incoming: Snippet[], mode: "merge" | "replace") => {
      let count = 0;
      mutate((draft) => {
        const normalized = incoming.map((s) => ({
          ...s,
          id: s.id || createId("sn"),
          slug: s.slug || slugify(s.title),
          tags: Array.isArray(s.tags) ? [...s.tags] : [],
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
        return draft;
      });
      if (incoming[0]?.id) {
        setSelectedId(incoming[0].id);
      }
      return count;
    },
    [mutate]
  );

  const resetToStarter = useCallback(() => {
    const fresh = createStarterVault();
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
        deleteSnippet,
        duplicateSnippet,
        togglePin,
        recordUsage,
        importSnippets,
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
