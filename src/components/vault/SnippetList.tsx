"use client";

import { Pin, Search, X } from "lucide-react";
import { KindBadge } from "@/components/vault/KindBadge";
import { extractVariables } from "@/lib/snipstack/template";
import type { Snippet, SortMode } from "@/lib/snipstack/types";

export function SnippetList({
  snippets,
  selectedId,
  query,
  sort,
  onQueryChange,
  onSortChange,
  onSelect,
  onTogglePin,
}: {
  snippets: Snippet[];
  selectedId: string | null;
  query: string;
  sort: SortMode;
  onQueryChange: (val: string) => void;
  onSortChange: (val: SortMode) => void;
  onSelect: (id: string) => void;
  onTogglePin: (id: string) => void;
}) {
  return (
    <section className="flex h-full min-h-0 flex-col border-r border-[var(--border)] bg-[var(--bg)]">
      <div className="space-y-2 border-b border-[var(--border)] bg-[var(--surface)] p-3">
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search or kind:cli tag:git..."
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
          <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
            {snippets.length} {snippets.length === 1 ? "result" : "results"}
          </span>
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
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {snippets.length === 0 ? (
          <div className="px-3 py-10 text-center text-xs text-[var(--ink-muted)]">
            No snippets match your current filter or query.
          </div>
        ) : (
          <ul className="space-y-1.5">
            {snippets.map((snippet) => {
              const active = snippet.id === selectedId;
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
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--ink-muted)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <KindBadge kind={snippet.kind} />
                        <span className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                          {snippet.language}
                        </span>
                      </div>
                      <button
                        type="button"
                        aria-label={
                          snippet.pinned ? "Unpin snippet" : "Pin snippet"
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePin(snippet.id);
                        }}
                        className={`shrink-0 rounded p-0.5 transition-colors ${
                          snippet.pinned
                            ? "text-[var(--accent)]"
                            : "text-[var(--ink-muted)] opacity-50 hover:opacity-100"
                        }`}
                      >
                        <Pin className="h-3 w-3" />
                      </button>
                    </div>

                    <h3 className="mt-2 truncate font-[var(--font-display)] text-[13px] font-semibold text-[var(--ink)]">
                      {snippet.title}
                    </h3>

                    <p className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[var(--ink-muted)]">
                      {snippet.description}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                      <span className="truncate">{snippet.folder}</span>
                      <span className="shrink-0">
                        {varCount} {varCount === 1 ? "var" : "vars"} ·{" "}
                        {snippet.usageCount}×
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
