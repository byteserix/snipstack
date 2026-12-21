"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Files,
  Pin,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { KindBadge } from "@/components/vault/KindBadge";
import {
  buildObsidianUri,
  exportSnippetToObsidianMd,
} from "@/lib/snipstack/markdown";
import {
  buildDefaultValues,
  extractVariables,
  renderTemplate,
  tokenizeTemplate,
} from "@/lib/snipstack/template";
import {
  SNIPPET_KINDS,
  type Snippet,
  type SnippetKind,
} from "@/lib/snipstack/types";

export function SnippetWorkbench({
  snippet,
  mode,
  onModeChange,
  onUpdate,
  onTogglePin,
  onDuplicate,
  onDelete,
  onCopySuccess,
}: {
  snippet: Snippet | null;
  mode: "use" | "edit";
  onModeChange: (m: "use" | "edit") => void;
  onUpdate: (id: string, patch: Partial<Omit<Snippet, "id">>) => void;
  onTogglePin: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onCopySuccess: (id: string) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [viewMode, setViewMode] = useState<"rendered" | "tokens">("rendered");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!snippet) {
      setValues({});
      return;
    }
    setValues(buildDefaultValues(snippet.body));
    setCopied(false);
  }, [snippet?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const variables = useMemo(
    () => (snippet ? extractVariables(snippet.body) : []),
    [snippet]
  );

  const rendered = useMemo(
    () => (snippet ? renderTemplate(snippet.body, values) : null),
    [snippet, values]
  );

  const tokens = useMemo(
    () => (snippet ? tokenizeTemplate(snippet.body) : []),
    [snippet]
  );

  const obsidianUri = useMemo(
    () => (snippet ? buildObsidianUri(snippet) : "#"),
    [snippet]
  );

  if (!snippet || !rendered) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg)] p-8 text-center">
        <div className="max-w-sm rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-6">
          <p className="font-[var(--font-display)] text-sm font-semibold text-[var(--ink)]">
            No snippet selected
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Pick an item from the list or create a new template to start filling
            variables and copying outputs.
          </p>
        </div>
      </div>
    );
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rendered.output);
      setCopied(true);
      onCopySuccess(snippet.id);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadMd = () => {
    const md = exportSnippetToObsidianMd(snippet);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${snippet.slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[var(--surface)]">
      {/* Header */}
      <div className="border-b border-[var(--border)] px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <KindBadge kind={snippet.kind} />
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {snippet.language}
              </span>
              <span className="text-[var(--border)]">·</span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                {snippet.folder}
              </span>
              <span className="text-[var(--border)]">·</span>
              <span className="font-mono text-[11px] text-[var(--ink-muted)] tabular-nums">
                {snippet.usageCount} copies
              </span>
            </div>
            <h1 className="font-[var(--font-display)] text-lg font-semibold tracking-tight text-[var(--ink)] sm:text-xl">
              {snippet.title}
            </h1>
            {snippet.description && (
              <p className="text-xs leading-5 text-[var(--ink-muted)]">
                {snippet.description}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <div className="flex rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => onModeChange("use")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  mode === "use"
                    ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                Fill &amp; Copy
              </button>
              <button
                type="button"
                onClick={() => onModeChange("edit")}
                className={`rounded px-2.5 py-1 text-xs font-medium ${
                  mode === "edit"
                    ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                Edit
              </button>
            </div>

            <button
              type="button"
              aria-label={snippet.pinned ? "Unpin snippet" : "Pin snippet"}
              onClick={() => onTogglePin(snippet.id)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md border ${
                snippet.pinned
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Duplicate snippet"
              onClick={() => onDuplicate(snippet.id)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              <Files className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Delete snippet"
              onClick={() => onDelete(snippet.id)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:border-[var(--danger)]/40 hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {snippet.tags.map((tag) => (
            <span
              key={tag}
              className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>

      {/* Mode: Fill & Copy */}
      {mode === "use" ? (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Live Variable Controls */}
          {variables.length > 0 && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  Variables ({variables.length})
                </span>
                <button
                  type="button"
                  onClick={() => setValues(buildDefaultValues(snippet.body))}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset defaults
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {variables.map((v) => {
                  const val = values[v.name] ?? "";
                  return (
                    <label key={v.name} className="block space-y-1">
                      <span className="flex items-center justify-between font-mono text-[11px] font-medium text-[var(--ink)]">
                        <span>{v.name}</span>
                        {!v.defaultValue && !val && (
                          <span className="text-[10px] text-[var(--warn)]">
                            required
                          </span>
                        )}
                      </span>
                      {v.choices && v.choices.length > 0 ? (
                        <select
                          aria-label={v.name}
                          value={val || v.choices[0]}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [v.name]: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
                        >
                          {v.choices.map((choice) => (
                            <option key={choice} value={choice}>
                              {choice}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type="text"
                          aria-label={v.name}
                          value={val}
                          placeholder={v.defaultValue ?? `Enter ${v.name}...`}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [v.name]: e.target.value,
                            }))
                          }
                          className="w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
                        />
                      )}
                    </label>
                  );
                })}
              </div>
            </section>
          )}

          {/* Rendered Output Card */}
          <section className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setViewMode("rendered")}
                  className={`rounded px-2 py-1 font-mono text-[11px] font-medium ${
                    viewMode === "rendered"
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  Rendered Output
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("tokens")}
                  className={`rounded px-2 py-1 font-mono text-[11px] font-medium ${
                    viewMode === "tokens"
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  Template Tokens
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleDownloadMd}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Save .md</span>
                </button>
                <a
                  href={obsidianUri}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Obsidian</span>
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Output
                    </>
                  )}
                </button>
              </div>
            </div>

            {rendered.unresolved.length > 0 && viewMode === "rendered" && (
              <div className="flex items-center gap-2 border-b border-[var(--warn)]/30 bg-[var(--warn-soft)] px-3.5 py-2 text-xs text-[var(--warn)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Unfilled variable(s):{" "}
                  <strong className="font-mono">
                    {rendered.unresolved.join(", ")}
                  </strong>
                </span>
              </div>
            )}

            <div className="overflow-x-auto p-4">
              {viewMode === "rendered" ? (
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--ink)]">
                  {rendered.output}
                </pre>
              ) : (
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--ink)]">
                  {tokens.map((tok, i) =>
                    tok.type === "text" ? (
                      <span key={i}>{tok.value}</span>
                    ) : (
                      <span
                        key={i}
                        className="rounded border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-1 py-0.5 text-[var(--accent)]"
                      >
                        {tok.raw}
                      </span>
                    )
                  )}
                </pre>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Mode: Edit */
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 sm:col-span-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Title
              </span>
              <input
                type="text"
                value={snippet.title}
                onChange={(e) =>
                  onUpdate(snippet.id, { title: e.target.value })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Kind
              </span>
              <select
                value={snippet.kind}
                onChange={(e) =>
                  onUpdate(snippet.id, { kind: e.target.value as SnippetKind })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)]"
              >
                {SNIPPET_KINDS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Language
              </span>
              <input
                type="text"
                value={snippet.language}
                onChange={(e) =>
                  onUpdate(snippet.id, { language: e.target.value })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Folder
              </span>
              <input
                type="text"
                value={snippet.folder}
                onChange={(e) =>
                  onUpdate(snippet.id, { folder: e.target.value })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Tags (comma-separated)
              </span>
              <input
                type="text"
                value={snippet.tags.join(", ")}
                onChange={(e) =>
                  onUpdate(snippet.id, {
                    tags: e.target.value
                      .split(",")
                      .map((t) => t.trim().toLowerCase())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              />
            </label>

            <label className="block space-y-1 sm:col-span-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Description
              </span>
              <input
                type="text"
                value={snippet.description}
                onChange={(e) =>
                  onUpdate(snippet.id, { description: e.target.value })
                }
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="flex items-center justify-between font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              <span>Template Body</span>
              <span className="font-normal normal-case">
                {"Supports {{var}}, {{var=default}}, {{var|opt1|opt2}}"}
              </span>
            </span>
            <textarea
              value={snippet.body}
              onChange={(e) => onUpdate(snippet.id, { body: e.target.value })}
              rows={12}
              className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
          </label>

          <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <div className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              Detected Variables ({variables.length})
            </div>
            {variables.length === 0 ? (
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                {"No placeholders yet. Wrap any token in {{name=default}}."}
              </p>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {variables.map((v) => (
                  <span
                    key={v.name}
                    className="rounded border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent)]"
                  >
                    {v.name}
                    {v.choices
                      ? ` (${v.choices.join(" | ")})`
                      : v.defaultValue
                        ? ` = ${v.defaultValue}`
                        : " (required)"}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
