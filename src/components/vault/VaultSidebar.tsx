"use client";

import { useState } from "react";
import {
  Check,
  Code2,
  Database,
  Folder,
  FolderPlus,
  Layers,
  Pencil,
  Pin,
  Plus,
  Settings2,
  Sparkles,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import type { SnippetKind, VaultFacets } from "@/lib/snipstack/types";

export interface VaultFilter {
  kind: SnippetKind | "all" | "pinned";
  folder: string | null;
  tags: string[];
}

export function VaultSidebar({
  facets,
  filter,
  onChangeFilter,
  onNewSnippet,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onRenameTag,
  onDeleteTag,
}: {
  facets: VaultFacets;
  filter: VaultFilter;
  onChangeFilter: (next: VaultFilter) => void;
  onNewSnippet: () => void;
  onCreateFolder: (name: string) => void;
  onRenameFolder: (oldName: string, newName: string) => void;
  onDeleteFolder: (name: string) => void;
  onRenameTag: (oldTag: string, newTag: string) => void;
  onDeleteTag: (tag: string) => void;
}) {
  const [manageMode, setManageMode] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [folderDraft, setFolderDraft] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [tagDraft, setTagDraft] = useState("");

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
    { id: "prompt", label: "AI Prompts", count: facets.byKind.prompt, icon: Sparkles },
  ];

  const toggleTag = (name: string) => {
    const exists = filter.tags.includes(name);
    const nextTags = exists
      ? filter.tags.filter((t) => t !== name)
      : [...filter.tags, name];
    onChangeFilter({ ...filter, kind: "all", tags: nextTags });
  };

  return (
    <aside className="flex h-full min-h-0 flex-col border-r border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center gap-1.5 border-b border-[var(--border)] p-3">
        <button
          type="button"
          onClick={onNewSnippet}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
          New Snippet
        </button>
        <button
          type="button"
          onClick={() => setManageMode((v) => !v)}
          aria-label="Manage folders and tags"
          title={manageMode ? "Done managing" : "Manage folders & tags"}
          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border transition-colors ${
            manageMode
              ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
          }`}
        >
          <Settings2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3">
        {/* Library kinds */}
        <div className="space-y-0.5">
          <div className="px-2 pb-1 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
            Library
          </div>
          {navRows.map((row) => {
            const Icon = row.icon;
            const active =
              filter.kind === row.id && !filter.folder && filter.tags.length === 0;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() =>
                  onChangeFilter({ kind: row.id, folder: null, tags: [] })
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

        {/* Folders */}
        <div className="space-y-0.5 border-t border-[var(--border)] pt-3">
          <div className="flex items-center justify-between px-2 pb-1">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              Folders
            </span>
            {filter.folder && (
              <button
                type="button"
                onClick={() => onChangeFilter({ ...filter, folder: null })}
                className="text-[10px] text-[var(--accent)] hover:underline"
              >
                Clear
              </button>
            )}
          </div>

          {manageMode && (
            <form
              className="mb-2 flex items-center gap-1 px-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newFolderName.trim()) return;
                onCreateFolder(newFolderName.trim());
                setNewFolderName("");
              }}
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="folder/sub..."
                aria-label="New folder name"
                className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 font-mono text-[11px] text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Add folder"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[var(--border)] bg-[var(--bg)] text-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                <FolderPlus className="h-3.5 w-3.5" />
              </button>
            </form>
          )}

          {facets.folders.map((folder) => {
            const active = filter.folder === folder.name;
            const depth = folder.name.split("/").length - 1;
            const display = depth > 0 ? folder.name.split("/").pop() : folder.name;

            if (editingFolder === folder.name) {
              return (
                <form
                  key={folder.name}
                  className="flex items-center gap-1 px-1 py-0.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onRenameFolder(folder.name, folderDraft);
                    setEditingFolder(null);
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={folderDraft}
                    onChange={(e) => setFolderDraft(e.target.value)}
                    className="min-w-0 flex-1 rounded border border-[var(--accent)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ink)] outline-none"
                  />
                  <button type="submit" aria-label="Save folder name" className="text-[var(--ok)]">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel rename"
                    onClick={() => setEditingFolder(null)}
                    className="text-[var(--ink-muted)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              );
            }

            return (
              <div
                key={folder.name}
                style={{ paddingLeft: `${depth * 10}px` }}
                className="group flex items-center gap-1"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilter({
                      ...filter,
                      kind: "all",
                      folder: active ? null : folder.name,
                    })
                  }
                  className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <Folder className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate font-mono text-[11px]" title={folder.name}>
                      {display}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] tabular-nums">{folder.count}</span>
                </button>
                {manageMode && (
                  <div className="flex shrink-0 items-center gap-0.5 pr-1">
                    <button
                      type="button"
                      aria-label={`Rename folder ${folder.name}`}
                      onClick={() => {
                        setEditingFolder(folder.name);
                        setFolderDraft(folder.name);
                      }}
                      className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete folder ${folder.name}`}
                      onClick={() => onDeleteFolder(folder.name)}
                      className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Tags */}
        <div className="border-t border-[var(--border)] pt-3">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              Tags {filter.tags.length > 0 ? `(${filter.tags.length})` : ""}
            </span>
            {filter.tags.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeFilter({ ...filter, tags: [] })}
                className="text-[10px] text-[var(--accent)] hover:underline"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1 px-1">
            {facets.tags.map((t) => {
              const active = filter.tags.includes(t.name);
              if (editingTag === t.name) {
                return (
                  <form
                    key={t.name}
                    className="flex w-full items-center gap-1 py-0.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      onRenameTag(t.name, tagDraft);
                      setEditingTag(null);
                    }}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      placeholder="New name (or merge)"
                      className="min-w-0 flex-1 rounded border border-[var(--accent)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink)] outline-none"
                    />
                    <button type="submit" aria-label="Save tag name" className="text-[var(--ok)]">
                      <Check className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      aria-label="Cancel tag rename"
                      onClick={() => setEditingTag(null)}
                      className="text-[var(--ink-muted)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </form>
                );
              }

              return (
                <div key={t.name} className="inline-flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => toggleTag(t.name)}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    }`}
                  >
                    #{t.name}
                    <span className="ml-1 opacity-60 tabular-nums">{t.count}</span>
                  </button>
                  {manageMode && (
                    <>
                      <button
                        type="button"
                        aria-label={`Rename or merge tag ${t.name}`}
                        onClick={() => {
                          setEditingTag(t.name);
                          setTagDraft(t.name);
                        }}
                        className="rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--ink)]"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete tag ${t.name}`}
                        onClick={() => onDeleteTag(t.name)}
                        className="rounded p-0.5 text-[var(--ink-muted)] hover:text-[var(--danger)]"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {manageMode && (
            <p className="mt-2 px-1 text-[10px] text-[var(--ink-muted)]">
              Tip: renaming a tag to an existing tag name automatically merges both tags.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
