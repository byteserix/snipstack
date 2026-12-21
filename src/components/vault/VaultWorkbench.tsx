"use client";

import { useMemo, useState } from "react";
import { useVaultStore } from "@/components/providers/VaultStoreProvider";
import { SnippetList } from "@/components/vault/SnippetList";
import { SnippetWorkbench } from "@/components/vault/SnippetWorkbench";
import {
  VaultSidebar,
  type VaultFilter,
} from "@/components/vault/VaultSidebar";
import { collectFacets, searchSnippets } from "@/lib/snipstack/search";
import type { SortMode } from "@/lib/snipstack/types";

type MobilePane = "browse" | "use" | "edit";

export function VaultWorkbench() {
  const {
    vault,
    selectedId,
    setSelectedId,
    createSnippet,
    updateSnippet,
    deleteSnippet,
    duplicateSnippet,
    togglePin,
    recordUsage,
  } = useVaultStore();

  const [filter, setFilter] = useState<VaultFilter>({
    kind: "all",
    folder: null,
    tag: null,
  });
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("pinned");
  const [mode, setMode] = useState<"use" | "edit">("use");
  const [mobilePane, setMobilePane] = useState<MobilePane>("browse");

  const facets = useMemo(() => collectFacets(vault.snippets), [vault.snippets]);

  const effectiveQuery = useMemo(() => {
    const parts: string[] = [];
    if (filter.kind === "pinned") parts.push("is:pinned");
    else if (filter.kind !== "all") parts.push(`kind:${filter.kind}`);
    if (filter.folder) parts.push(`folder:${filter.folder}`);
    if (filter.tag) parts.push(`tag:${filter.tag}`);
    if (query.trim()) parts.push(query.trim());
    return parts.join(" ");
  }, [filter, query]);

  const filteredSnippets = useMemo(
    () => searchSnippets(vault.snippets, effectiveQuery, sort),
    [vault.snippets, effectiveQuery, sort]
  );

  const selectedSnippet =
    vault.snippets.find((s) => s.id === selectedId) ??
    filteredSnippets[0] ??
    null;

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

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[600px] flex-col">
      {/* Mobile Pane Switcher */}
      <div className="flex border-b border-[var(--border)] bg-[var(--bg)] p-1 lg:hidden">
        {(
          [
            { id: "browse", label: "Browse" },
            { id: "use", label: "Fill & Copy" },
            { id: "edit", label: "Edit" },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            onClick={() => {
              setMobilePane(pane.id);
              if (pane.id === "edit") setMode("edit");
              if (pane.id === "use") setMode("use");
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
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[232px_304px_minmax(0,1fr)]">
        <div className="hidden min-h-0 lg:block">
          <VaultSidebar
            facets={facets}
            filter={filter}
            onChangeFilter={setFilter}
            onNewSnippet={handleNewSnippet}
          />
        </div>

        <div
          className={`min-h-0 ${
            mobilePane === "browse" ? "block" : "hidden lg:block"
          }`}
        >
          <SnippetList
            snippets={filteredSnippets}
            selectedId={selectedSnippet?.id ?? null}
            query={query}
            sort={sort}
            onQueryChange={setQuery}
            onSortChange={setSort}
            onSelect={(id) => {
              setSelectedId(id);
              setMode("use");
              setMobilePane("use");
            }}
            onTogglePin={togglePin}
          />
        </div>

        <div
          className={`min-h-0 min-w-0 ${
            mobilePane === "use" || mobilePane === "edit"
              ? "block"
              : "hidden lg:block"
          }`}
        >
          <SnippetWorkbench
            snippet={selectedSnippet}
            mode={mode}
            onModeChange={(next) => {
              setMode(next);
              setMobilePane(next);
            }}
            onUpdate={updateSnippet}
            onTogglePin={togglePin}
            onDuplicate={duplicateSnippet}
            onDelete={deleteSnippet}
            onCopySuccess={recordUsage}
          />
        </div>
      </div>
    </div>
  );
}
