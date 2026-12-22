"use client";

import { useEffect, useMemo, useState } from "react";
import { Share2, X } from "lucide-react";
import { useVaultStore } from "@/components/providers/VaultStoreProvider";
import { SnippetList } from "@/components/vault/SnippetList";
import { SnippetWorkbench } from "@/components/vault/SnippetWorkbench";
import {
  VaultSidebar,
  type VaultFilter,
} from "@/components/vault/VaultSidebar";
import { collectFacets, searchSnippetsWithMeta } from "@/lib/snipstack/search";
import {
  createSharePack,
  decodeSharePackFromHash,
  encodeSharePackToHash,
  type SharePack,
} from "@/lib/snipstack/share";
import { exportVaultToZip } from "@/lib/snipstack/zip";
import type { SortMode } from "@/lib/snipstack/types";

type MobilePane = "browse" | "use" | "edit" | "history";

export function VaultWorkbench() {
  const {
    vault,
    selectedId,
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
    deleteTag,
    bulkUpdateSnippets,
    importSharePack,
  } = useVaultStore();

  const [filter, setFilter] = useState<VaultFilter>({
    kind: "all",
    folder: null,
    tags: [],
  });
  const [query, setQuery] = useState("");
  const [fuzzyEnabled, setFuzzyEnabled] = useState(true);
  const [sort, setSort] = useState<SortMode>("pinned");
  const [mode, setMode] = useState<"use" | "edit" | "history">("use");
  const [mobilePane, setMobilePane] = useState<MobilePane>("browse");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [incomingShare, setIncomingShare] = useState<SharePack | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash.startsWith("#share=")) {
        const pack = decodeSharePackFromHash(window.location.hash);
        if (pack) setIncomingShare(pack);
      }
    };
    checkHash();
    window.addEventListener("hashchange", checkHash);
    return () => window.removeEventListener("hashchange", checkHash);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const facets = useMemo(
    () => collectFacets(vault.snippets, vault.folders ?? []),
    [vault.snippets, vault.folders]
  );

  const effectiveQuery = useMemo(() => {
    const parts: string[] = [];
    if (filter.kind === "pinned") parts.push("is:pinned");
    else if (filter.kind !== "all") parts.push(`kind:${filter.kind}`);
    if (filter.folder) parts.push(`folder:${filter.folder}`);
    for (const t of filter.tags) parts.push(`tag:${t}`);
    if (query.trim()) parts.push(query.trim());
    return parts.join(" ");
  }, [filter, query]);

  const searchResults = useMemo(
    () =>
      searchSnippetsWithMeta(vault.snippets, effectiveQuery, sort, {
        fuzzy: fuzzyEnabled,
      }),
    [vault.snippets, effectiveQuery, sort, fuzzyEnabled]
  );

  const selectedSnippet =
    vault.snippets.find((s) => s.id === selectedId) ??
    searchResults[0]?.snippet ??
    null;

  const folderNames = useMemo(
    () => facets.folders.map((f) => f.name),
    [facets.folders]
  );

  const handleNewSnippet = () => {
    const nextKind =
      filter.kind !== "all" && filter.kind !== "pinned" ? filter.kind : "cli";
    createSnippet({
      kind: nextKind,
      folder: filter.folder ?? "scratch",
    });
    setMode("edit");
    setMobilePane("edit");
  };

  const handleToggleSelectId = (id: string, rangeFrom?: string | null) => {
    if (rangeFrom) {
      const order = searchResults.map((r) => r.snippet.id);
      const a = order.indexOf(rangeFrom);
      const b = order.indexOf(id);
      if (a !== -1 && b !== -1) {
        const [start, end] = a < b ? [a, b] : [b, a];
        const slice = order.slice(start, end + 1);
        setSelectedIds((prev) => Array.from(new Set([...prev, ...slice])));
        return;
      }
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkShare = async () => {
    const picked = vault.snippets.filter((s) => selectedIds.includes(s.id));
    if (picked.length === 0) return;
    const pack = createSharePack(picked, `SnipStack Pack (${picked.length})`);
    const hash = encodeSharePackToHash(pack);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setToast(`Copied #share link for ${picked.length} snippet(s)`);
    } catch {
      const blob = new Blob([JSON.stringify(pack, null, 2)], {
        type: "application/json",
      });
      const a = document.createElement("a");
      const href = URL.createObjectURL(blob);
      a.href = href;
      a.download = "snipstack-pack.snippack.json";
      a.click();
      URL.revokeObjectURL(href);
      setToast(`Downloaded .snippack.json (${picked.length} snippets)`);
    }
  };

  const handleBulkExportZip = () => {
    const picked = vault.snippets.filter((s) => selectedIds.includes(s.id));
    if (picked.length === 0) return;
    const zipBytes = exportVaultToZip(
      { ...vault, name: `${vault.name} (Selection)`, snippets: picked },
      { obsidian: vault.obsidian, includeGitFiles: true }
    );
    const blob = new Blob([zipBytes.slice().buffer], { type: "application/zip" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "snipstack-selection.zip";
    a.click();
    URL.revokeObjectURL(url);
    setToast(`Exported ${picked.length} snippet(s) to ZIP`);
  };

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[600px] flex-col">
      {/* Incoming #share=... Banner */}
      {incomingShare && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2 text-xs"
        >
          <span className="inline-flex items-center gap-2 text-[var(--ink)]">
            <Share2 className="h-3.5 w-3.5 text-[var(--accent)]" />
            Shared pack:{" "}
            <strong>{incomingShare.collectionName}</strong> (
            {incomingShare.snippets.length}{" "}
            {incomingShare.snippets.length === 1 ? "snippet" : "snippets"})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const count = importSharePack(incomingShare, "merge");
                window.history.replaceState(null, "", window.location.pathname);
                setIncomingShare(null);
                setToast(`Imported ${count} snippet(s) from shared pack`);
              }}
              className="rounded bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              Import into Vault
            </button>
            <button
              type="button"
              aria-label="Dismiss shared pack"
              onClick={() => {
                window.history.replaceState(null, "", window.location.pathname);
                setIncomingShare(null);
              }}
              className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Pane Switcher */}
      <div className="flex border-b border-[var(--border)] bg-[var(--bg)] p-1 lg:hidden">
        {(
          [
            { id: "browse", label: "Browse" },
            { id: "use", label: "Fill" },
            { id: "edit", label: "Edit" },
            { id: "history", label: "History" },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => {
              setMobilePane(pane.id);
              if (pane.id !== "browse") setMode(pane.id);
            }}
            className={`flex-1 rounded px-2 py-1.5 text-xs font-medium ${
              mobilePane === pane.id
                ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                : "text-[var(--ink-muted)]"
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* 3-Column Archival Ledger */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[240px_316px_minmax(0,1fr)]">
        <div className="hidden min-h-0 lg:block">
          <VaultSidebar
            facets={facets}
            filter={filter}
            onChangeFilter={setFilter}
            onNewSnippet={handleNewSnippet}
            onCreateFolder={(name) => {
              createFolder(name);
              setToast(`Created folder "${name}"`);
            }}
            onRenameFolder={(oldName, newName) => {
              renameFolder(oldName, newName);
              if (filter.folder === oldName) {
                setFilter({ ...filter, folder: newName });
              }
              setToast(`Renamed "${oldName}" → "${newName}"`);
            }}
            onDeleteFolder={(name) => {
              deleteFolder(name, "general");
              if (filter.folder === name) setFilter({ ...filter, folder: null });
              setToast(`Removed folder "${name}"`);
            }}
            onRenameTag={(oldTag, newTag) => {
              renameTag(oldTag, newTag);
              setFilter((f) => ({
                ...f,
                tags: f.tags.map((t) => (t === oldTag ? newTag.toLowerCase() : t)),
              }));
              setToast(`Updated tag #${oldTag} → #${newTag.toLowerCase()}`);
            }}
            onDeleteTag={(tag) => {
              deleteTag(tag);
              setFilter((f) => ({ ...f, tags: f.tags.filter((t) => t !== tag) }));
              setToast(`Removed tag #${tag}`);
            }}
          />
        </div>

        <div
          className={`min-h-0 ${
            mobilePane === "browse" ? "block" : "hidden lg:block"
          }`}
        >
          <SnippetList
            results={searchResults}
            selectedId={selectedSnippet?.id ?? null}
            selectedIds={selectedIds}
            query={query}
            sort={sort}
            fuzzyEnabled={fuzzyEnabled}
            folders={folderNames}
            onQueryChange={setQuery}
            onSortChange={setSort}
            onToggleFuzzy={() => setFuzzyEnabled((v) => !v)}
            onSelect={(id) => {
              setSelectedId(id);
              setMode("use");
              setMobilePane("use");
            }}
            onTogglePin={togglePin}
            onToggleSelectId={handleToggleSelectId}
            onSelectAll={() =>
              setSelectedIds(searchResults.map((r) => r.snippet.id))
            }
            onClearSelection={() => setSelectedIds([])}
            onBulkMoveFolder={(folder) => {
              const n = bulkUpdateSnippets(selectedIds, {
                type: "move-folder",
                folder,
              });
              setToast(`Moved ${n} snippet(s) to "${folder}"`);
            }}
            onBulkAddTag={(tag) => {
              const n = bulkUpdateSnippets(selectedIds, { type: "add-tag", tag });
              setToast(`Added #${tag} to ${n} snippet(s)`);
            }}
            onBulkPin={(pinned) => {
              const n = bulkUpdateSnippets(selectedIds, { type: "pin", pinned });
              setToast(`${pinned ? "Pinned" : "Unpinned"} ${n} snippet(s)`);
            }}
            onBulkDelete={() => {
              const n = bulkUpdateSnippets(selectedIds, { type: "delete" });
              setSelectedIds([]);
              setToast(`Deleted ${n} snippet(s)`);
            }}
            onBulkShare={handleBulkShare}
            onBulkExportZip={handleBulkExportZip}
          />
        </div>

        <div
          className={`min-h-0 min-w-0 ${
            mobilePane === "use" || mobilePane === "edit" || mobilePane === "history"
              ? "block"
              : "hidden lg:block"
          }`}
        >
          <SnippetWorkbench
            snippet={selectedSnippet}
            allSnippets={vault.snippets}
            obsidianConfig={vault.obsidian}
            mode={mode}
            onModeChange={(next) => {
              setMode(next);
              setMobilePane(next);
            }}
            onUpdate={updateSnippet}
            onSaveRevision={(id, msg) => {
              saveRevision(id, msg);
              setToast("Saved revision snapshot");
            }}
            onRestoreRevision={(id, version) => {
              if (restoreRevision(id, version)) {
                setToast(`Restored to v${version}`);
              }
            }}
            onTogglePin={togglePin}
            onDuplicate={duplicateSnippet}
            onDelete={deleteSnippet}
            onCopySuccess={recordUsage}
          />
        </div>
      </div>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full border border-[var(--accent)] bg-[var(--surface)] px-4 py-1.5 text-xs font-medium text-[var(--ink)] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
