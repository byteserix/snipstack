"use client";

import { useRef, useState } from "react";
import {
  CheckSquare,
  Download,
  FolderInput,
  Pin,
  Search,
  Share2,
  Square,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { KindBadge } from "@/components/vault/KindBadge";
import { extractVariables } from "@/lib/snipstack/template";
import type { SearchMatchResult, SortMode } from "@/lib/snipstack/types";

export function SnippetList({
  results,
  selectedId,
  selectedIds,
  query,
  sort,
  fuzzyEnabled,
  folders,
  onQueryChange,
  onSortChange,
  onToggleFuzzy,
  onSelect,
  onTogglePin,
  onToggleSelectId,
  onSelectAll,
  onClearSelection,
  onBulkMoveFolder,
  onBulkAddTag,
  onBulkPin,
  onBulkDelete,
  onBulkShare,
  onBulkExportZip,
}: {
  results: SearchMatchResult[];
  selectedId: string | null;
  selectedIds: string[];
  query: string;
  sort: SortMode;
  fuzzyEnabled: boolean;
  folders: string[];
  onQueryChange: (val: string) => void;
  onSortChange: (val: SortMode) => void;
  onToggleFuzzy: () => void;
  onSelect: (id: string) => void;
  onTogglePin: (id: string) => void;
  onToggleSelectId: (id: string, rangeFrom?: string | null) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onBulkMoveFolder: (folder: string) => void;
  onBulkAddTag: (tag: string) => void;
  onBulkPin: (pinned: boolean) => void;
  onBulkDelete: () => void;
  onBulkShare: () => void;
  onBulkExportZip: () => void;
}) {
  const lastClickedRef = useRef<string | null>(null);
  const [bulkTagOpen, setBulkTagOpen] = useState(false);
  const [bulkTagVal, setBulkTagVal] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedSet = new Set(selectedIds);
  const hasSelection = selectedIds.length > 0;
  const allSelected = results.length > 0 && results.every((r) => selectedSet.has(r.snippet.id));

  return (
    <section className="flex h-full min-h-0 flex-col border-r border-[var(--border)] bg-[var(--bg)]">
      <div className="space-y-2 border-b border-[var(--border)] bg-[var(--surface)] p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder='Search, "phrase", -tag:draft, has:vars...'
            aria-label="Search snippets"
            className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] py-1.5 pr-7 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onQueryChange("")}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </label>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={allSelected ? onClearSelection : onSelectAll}
              title={allSelected ? "Clear selection" : "Select all results"}
              className="inline-flex items-center gap-1 rounded px-1 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
            >
              {allSelected ? (
                <CheckSquare className="h-3 w-3 text-[var(--accent)]" />
              ) : (
                <Square className="h-3 w-3" />
              )}
              <span className="tabular-nums">
                {hasSelection
                  ? `${selectedIds.length} sel`
                  : `${results.length} ${results.length === 1 ? "item" : "items"}`}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleFuzzy}
              title="Toggle typo-tolerant fuzzy matching"
              className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                fuzzyEnabled
                  ? "border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] text-[var(--ink-muted)]"
              }`}
            >
              fuzzy
            </button>
          </div>
          <select
            aria-label="Sort snippets"
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortMode)}
            className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="pinned">Pinned &amp; Recent</option>
            <option value="popular">Most Used</option>
            <option value="alpha">A–Z</option>
          </select>
        </div>

        {/* Sticky Bulk Actions Bar */}
        {hasSelection && (
          <div className="space-y-2 rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-2">
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium text-[var(--accent)]">
              <span>{selectedIds.length} selected</span>
              <button
                type="button"
                onClick={() => {
                  onClearSelection();
                  setConfirmDelete(false);
                }}
                className="text-[10px] hover:underline"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <div className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">
                <FolderInput className="h-3 w-3 text-[var(--ink-muted)]" />
                <select
                  aria-label="Bulk move to folder"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      onBulkMoveFolder(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="bg-transparent text-[10px] text-[var(--ink)] outline-none"
                >
                  <option value="">Move…</option>
                  {folders.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setBulkTagOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] text-[var(--ink)] hover:border-[var(--accent)]"
              >
                <Tag className="h-3 w-3" />
                +Tag
              </button>
              <button
                type="button"
                onClick={() => onBulkPin(true)}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] text-[var(--ink)] hover:border-[var(--accent)]"
              >
                <Pin className="h-3 w-3" />
                Pin
              </button>
              <button
                type="button"
                onClick={onBulkShare}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] text-[var(--ink)] hover:border-[var(--accent)]"
              >
                <Share2 className="h-3 w-3" />
                Share
              </button>
              <button
                type="button"
                onClick={onBulkExportZip}
                className="inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] text-[var(--ink)] hover:border-[var(--accent)]"
              >
                <Download className="h-3 w-3" />
                ZIP
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  onBulkDelete();
                  setConfirmDelete(false);
                }}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                  confirmDelete
                    ? "border-[var(--danger)] bg-[var(--danger)] text-white"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--danger)]"
                }`}
              >
                <Trash2 className="h-3 w-3" />
                {confirmDelete ? "Confirm?" : "Delete"}
              </button>
            </div>
            {bulkTagOpen && (
              <form
                className="flex items-center gap-1"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!bulkTagVal.trim()) return;
                  onBulkAddTag(bulkTagVal.trim());
                  setBulkTagVal("");
                  setBulkTagOpen(false);
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={bulkTagVal}
                  onChange={(e) => setBulkTagVal(e.target.value)}
                  placeholder="tag name..."
                  className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-[var(--accent)] px-2 py-0.5 text-[10px] font-medium text-white"
                >
                  Apply
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {results.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-[var(--ink-muted)]">
            No snippets match your current filter or query.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {results.map((res) => {
              const snippet = res.snippet;
              const active = snippet.id === selectedId;
              const checked = selectedSet.has(snippet.id);
              const varCount = extractVariables(snippet.body).length;
              return (
                <li key={snippet.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelect(snippet.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelect(snippet.id);
                      }
                    }}
                    className={`cursor-pointer rounded-md border p-3 transition-colors ${
                      active
                        ? "border-[var(--accent)] bg-[var(--surface)] ring-1 ring-[var(--accent)]"
                        : checked
                          ? "border-[var(--accent)]/60 bg-[var(--accent-soft)]/50"
                          : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={checked ? `Deselect ${snippet.title}` : `Select ${snippet.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSelectId(
                              snippet.id,
                              e.shiftKey ? lastClickedRef.current : null
                            );
                            lastClickedRef.current = snippet.id;
                          }}
                          className={`shrink-0 rounded p-0.5 ${
                            checked
                              ? "text-[var(--accent)]"
                              : "text-[var(--ink-muted)] opacity-55 hover:opacity-100"
                          }`}
                        >
                          {checked ? (
                            <CheckSquare className="h-3.5 w-3.5" />
                          ) : (
                            <Square className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <KindBadge kind={snippet.kind} />
                        <span className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                          {snippet.language}
                        </span>
                        {(res.matchType === "fuzzy" || res.matchType === "phrase") && (
                          <span className="rounded bg-[var(--warn-soft)] px-1 font-mono text-[9px] font-semibold text-[var(--warn)] uppercase">
                            {res.matchType}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="font-mono text-[9px] text-[var(--ink-muted)] tabular-nums">
                          v{snippet.version ?? 1}
                        </span>
                        <button
                          type="button"
                          aria-label={snippet.pinned ? "Unpin snippet" : "Pin snippet"}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(snippet.id);
                          }}
                          className={`rounded p-0.5 transition-colors ${
                            snippet.pinned
                              ? "text-[var(--accent)]"
                              : "text-[var(--ink-muted)] opacity-50 hover:opacity-100"
                          }`}
                        >
                          <Pin className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <h3 className="mt-2 truncate font-[var(--font-display)] text-[13px] font-semibold text-[var(--ink)]">
                      {snippet.title}
                    </h3>

                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[var(--ink-muted)]">
                      {res.excerpt || snippet.description}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                      <span className="truncate">{snippet.folder}</span>
                      <span className="shrink-0">
                        {varCount} {varCount === 1 ? "var" : "vars"} · {snippet.usageCount}×
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
