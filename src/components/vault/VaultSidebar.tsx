"use client";

import {
  Code2,
  Database,
  Folder,
  Layers,
  Pin,
  Plus,
  Sparkles,
  Terminal,
} from "lucide-react";
import type { SnippetKind, VaultFacets } from "@/lib/snipstack/types";

export interface VaultFilter {
  kind: SnippetKind | "all" | "pinned";
  folder: string | null;
  tag: string | null;
}

export function VaultSidebar({
  facets,
  filter,
  onChangeFilter,
  onNewSnippet,
}: {
  facets: VaultFacets;
  filter: VaultFilter;
  onChangeFilter: (next: VaultFilter) => void;
  onNewSnippet: () => void;
}) {
  const navRows: Array<{
    id: VaultFilter["kind"];
    label: string;
    count: number;
    icon: typeof Layers;
  }> = [
    { id: "all", label: "All Snippets", count: facets.total, icon: Layers },
    { id: "pinned", label: "Pinned", count: facets.pinned, icon: Pin },
    { id: "cli", label: "CLI Recipes", count: facets.byKind.cli, icon: Terminal },
    { id: "code", label: "Code", count: facets.byKind.code, icon: Code2 },
    { id: "sql", label: "SQL Queries", count: facets.byKind.sql, icon: Database },
    {
      id: "prompt",
      label: "AI Prompts",
      count: facets.byKind.prompt,
      icon: Sparkles,
    },
  ];

  return (
    <aside className="flex h-full min-h-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
      <div className="border-b border-[var(--border)] p-3">
        <button
          type="button"
          onClick={onNewSnippet}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Snippet
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
        <div className="space-y-0.5">
          <div className="px-2 pb-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            Library
          </div>
          {navRows.map((row) => {
            const Icon = row.icon;
            const active =
              filter.kind === row.id && !filter.folder && !filter.tag;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() =>
                  onChangeFilter({ kind: row.id, folder: null, tag: null })
                }
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : "text-[var(--ink)] hover:bg-[var(--surface-muted)]"
                }`}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <span className="truncate">{row.label}</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                  {row.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="space-y-0.5 border-t border-[var(--border)] pt-3">
          <div className="px-2 pb-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            Folders
          </div>
          {facets.folders.map((folder) => {
            const active = filter.folder === folder.name;
            return (
              <button
                key={folder.name}
                type="button"
                onClick={() =>
                  onChangeFilter({
                    kind: "all",
                    folder: active ? null : folder.name,
                    tag: null,
                  })
                }
                className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                  active
                    ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                    : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Folder className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate font-mono text-[11px]">
                    {folder.name}
                  </span>
                </span>
                <span className="font-mono text-[10px] tabular-nums">
                  {folder.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="border-t border-[var(--border)] pt-3">
          <div className="px-2 pb-2 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            Tags
          </div>
          <div className="flex flex-wrap gap-1 px-1">
            {facets.tags.map((t) => {
              const active = filter.tag === t.name;
              return (
                <button
                  key={t.name}
                  type="button"
                  onClick={() =>
                    onChangeFilter({
                      kind: "all",
                      folder: null,
                      tag: active ? null : t.name,
                    })
                  }
                  className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  #{t.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </aside>
  );
}
