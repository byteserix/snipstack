"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Files,
  Hash,
  History,
  Pin,
  RotateCcw,
  Save,
  Share2,
  Trash2,
} from "lucide-react";
import { KindBadge } from "@/components/vault/KindBadge";
import { computeLineDiff, summarizeDiff } from "@/lib/snipstack/diff";
import { highlightCode, type HighlightTokenKind } from "@/lib/snipstack/highlight";
import { buildObsidianUri, exportSnippetToObsidianMd } from "@/lib/snipstack/markdown";
import { createSharePack, encodeSharePackToHash } from "@/lib/snipstack/share";
import {
  buildDefaultValues,
  extractVariables,
  renderTemplate,
  tokenizeTemplate,
  validateTemplate,
} from "@/lib/snipstack/template";
import {
  SNIPPET_KINDS,
  type ObsidianConfig,
  type Snippet,
  type SnippetKind,
} from "@/lib/snipstack/types";

const HL_COLOR_CLASS: Record<HighlightTokenKind, string> = {
  plain: "text-[var(--ink)]",
  keyword: "font-medium text-[var(--hl-keyword)]",
  string: "text-[var(--hl-string)]",
  comment: "italic text-[var(--hl-comment)]",
  number: "text-[var(--hl-number)]",
  fn: "text-[var(--hl-fn)]",
  operator: "text-[var(--hl-operator)]",
  var: "rounded border border-[var(--hl-var)]/35 bg-[var(--warn-soft)] px-0.5 text-[var(--hl-var)]",
  heading: "font-semibold text-[var(--hl-heading)]",
};

const QUICK_INSERTS = [
  { label: "{{var=default}}", value: "{{var=default}}" },
  { label: "{{env|dev|prod}}", value: "{{env|dev|prod}}" },
  { label: "{{name -> kebab}}", value: "{{name -> kebab}}" },
  { label: "{{port:number=3000}}", value: "{{port:number=3000}}" },
  { label: "{{#if flag}}…{{/if}}", value: "{{#if flag}}\n  --verbose\n{{/if}}" },
  { label: "{{$date}}", value: "{{$date}}" },
];

export function SnippetWorkbench({
  snippet,
  allSnippets,
  obsidianConfig,
  mode,
  onModeChange,
  onUpdate,
  onSaveRevision,
  onRestoreRevision,
  onTogglePin,
  onDuplicate,
  onDelete,
  onCopySuccess,
}: {
  snippet: Snippet | null;
  allSnippets: Snippet[];
  obsidianConfig?: ObsidianConfig;
  mode: "use" | "edit" | "history";
  onModeChange: (m: "use" | "edit" | "history") => void;
  onUpdate: (
    id: string,
    patch: Partial<Omit<Snippet, "id">>,
    options?: { recordRevision?: boolean; message?: string }
  ) => void;
  onSaveRevision: (id: string, message?: string) => void;
  onRestoreRevision: (id: string, version: number) => void;
  onTogglePin: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onCopySuccess: (id: string) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [viewMode, setViewMode] = useState<"rendered" | "tokens">("rendered");
  const [showLineNumbers, setShowLineNumbers] = useState(true);
  const [copied, setCopied] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [revNote, setRevNote] = useState("");
  const [selectedRevVersion, setSelectedRevVersion] = useState<number | null>(null);

  useEffect(() => {
    if (!snippet) {
      setValues({});
      return;
    }
    setValues(buildDefaultValues(snippet.body));
    setCopied(false);
    setSelectedRevVersion(snippet.history?.[0]?.version ?? null);
  }, [snippet?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const variables = useMemo(
    () => (snippet ? extractVariables(snippet.body) : []),
    [snippet]
  );

  const rendered = useMemo(
    () => (snippet ? renderTemplate(snippet.body, values) : null),
    [snippet, values]
  );

  const validation = useMemo(
    () => (snippet ? validateTemplate(snippet.body, values) : null),
    [snippet, values]
  );

  const syntaxValidation = useMemo(
    () => (snippet ? validateTemplate(snippet.body) : null),
    [snippet]
  );

  const tokens = useMemo(
    () => (snippet ? tokenizeTemplate(snippet.body) : []),
    [snippet]
  );

  const highlightedLines = useMemo(
    () => (snippet && rendered ? highlightCode(rendered.output, snippet.language) : []),
    [snippet, rendered]
  );

  const obsidianUri = useMemo(
    () =>
      snippet
        ? buildObsidianUri(
            snippet,
            obsidianConfig?.vaultName,
            obsidianConfig?.rootFolder || "SnipStack"
          )
        : "#",
    [snippet, obsidianConfig]
  );

  const relatedSnippets = useMemo(() => {
    if (!snippet) return [];
    return allSnippets
      .filter(
        (other) =>
          other.id !== snippet.id &&
          (other.folder === snippet.folder ||
            other.tags.some((t) => snippet.tags.includes(t)))
      )
      .slice(0, 5);
  }, [allSnippets, snippet]);

  // Ctrl+Shift+C quick copy rendered output
  useEffect(() => {
    if (!snippet || !rendered) return;
    const onKey = async (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "c") {
        e.preventDefault();
        try {
          await navigator.clipboard.writeText(rendered.output);
          setCopied(true);
          onCopySuccess(snippet.id);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          // Ignore
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [snippet, rendered, onCopySuccess]);

  if (!snippet || !rendered || !validation) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg)] p-8 text-center">
        <div className="max-w-sm rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface)] p-6">
          <p className="font-[var(--font-display)] text-sm font-semibold text-[var(--ink)]">
            No snippet selected
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Pick an item from the list or create a new template to start filling
            variables, validating inputs, and copying outputs.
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

  const handleShare = async () => {
    const pack = createSharePack([snippet], snippet.title);
    const hash = encodeSharePackToHash(pack);
    const url = `${window.location.origin}${window.location.pathname}${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setSharedCopied(true);
      setTimeout(() => setSharedCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownloadMd = () => {
    const md = exportSnippetToObsidianMd(snippet, {
      relatedSnippets:
        obsidianConfig?.includeRelatedLinks !== false ? relatedSnippets : [],
      includeFrontmatterV2: true,
      rootFolder: obsidianConfig?.rootFolder || "SnipStack",
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${snippet.slug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const revisions = snippet.history ?? [];
  const activeRevision =
    revisions.find((r) => r.version === selectedRevVersion) ?? revisions[0] ?? null;
  const diffLines = activeRevision
    ? computeLineDiff(activeRevision.body, snippet.body)
    : [];
  const diffStats = summarizeDiff(diffLines);

  const errorByVar = new Map<string, string>();
  for (const issue of validation.issues) {
    if (issue.variable && issue.severity === "error") {
      errorByVar.set(issue.variable, issue.message);
    }
  }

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
              <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink)] tabular-nums">
                v{snippet.version ?? 1}
              </span>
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

          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <div className="flex rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => onModeChange("use")}
                className={`rounded px-2 py-1 text-xs font-medium sm:px-2.5 ${
                  mode === "use"
                    ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <span className="hidden sm:inline">Fill &amp; Copy</span>
                <span className="sm:hidden">Fill</span>
              </button>
              <button
                type="button"
                onClick={() => onModeChange("edit")}
                className={`rounded px-2 py-1 text-xs font-medium sm:px-2.5 ${
                  mode === "edit"
                    ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => onModeChange("history")}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium sm:px-2.5 ${
                  mode === "history"
                    ? "bg-[var(--surface)] text-[var(--ink)] ring-1 ring-[var(--border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                <History className="h-3 w-3" />
                <span className="hidden sm:inline">History</span> ({revisions.length})
              </button>
            </div>

            <button
              type="button"
              aria-label="Share snippet link"
              title={sharedCopied ? "Share link copied!" : "Copy #share link"}
              onClick={handleShare}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--bg)] text-[var(--ink-muted)] hover:text-[var(--accent)]"
            >
              {sharedCopied ? (
                <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
              ) : (
                <Share2 className="h-3.5 w-3.5" />
              )}
            </button>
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
      {mode === "use" && (
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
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
                  const varError = errorByVar.get(v.name);

                  if (v.varType === "flag") {
                    const checked = Boolean(
                      val && !["false", "0", "no", "off"].includes(val.toLowerCase())
                    );
                    return (
                      <label
                        key={v.name}
                        className="flex cursor-pointer items-center gap-2.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [v.name]: e.target.checked ? "true" : "",
                            }))
                          }
                          className="accent-[var(--accent)]"
                        />
                        <span className="font-mono font-medium text-[var(--ink)]">{v.name}</span>
                        <span className="ml-auto font-mono text-[10px] text-[var(--ink-muted)]">
                          flag
                        </span>
                      </label>
                    );
                  }

                  return (
                    <label key={v.name} className="block space-y-1">
                      <span className="flex items-center justify-between font-mono text-[11px] font-medium text-[var(--ink)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span>{v.name}</span>
                          {v.varType && v.varType !== "text" && (
                            <span className="rounded bg-[var(--surface-muted)] px-1 text-[9px] text-[var(--ink-muted)]">
                              {v.varType}
                            </span>
                          )}
                          {v.transforms && v.transforms.length > 0 && (
                            <span className="text-[9px] text-[var(--accent)]">
                              →{v.transforms.join("→")}
                            </span>
                          )}
                        </span>
                        {!v.defaultValue && !val && (
                          <span className="text-[10px] text-[var(--warn)]">required</span>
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
                          type={v.varType === "number" ? "text" : v.varType === "email" ? "email" : "text"}
                          aria-label={v.name}
                          value={val}
                          placeholder={v.defaultValue ?? `Enter ${v.name}...`}
                          onChange={(e) =>
                            setValues((prev) => ({
                              ...prev,
                              [v.name]: e.target.value,
                            }))
                          }
                          className={`w-full rounded-md border bg-[var(--surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none ${
                            varError
                              ? "border-[var(--danger)] focus:border-[var(--danger)]"
                              : "border-[var(--border)] focus:border-[var(--accent)]"
                          }`}
                        />
                      )}
                      {varError && (
                        <p className="text-[10px] text-[var(--danger)]">{varError}</p>
                      )}
                    </label>
                  );
                })}
              </div>
            </section>
          )}

          {/* Syntax-Highlighted Output Card */}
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
                <button
                  type="button"
                  onClick={() => setShowLineNumbers((v) => !v)}
                  aria-label="Toggle line numbers"
                  title="Toggle line numbers"
                  className={`ml-1 rounded p-1 ${
                    showLineNumbers
                      ? "bg-[var(--surface-muted)] text-[var(--ink)]"
                      : "text-[var(--ink-muted)]"
                  }`}
                >
                  <Hash className="h-3.5 w-3.5" />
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
                  title="Copy rendered output (Ctrl+Shift+C)"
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

            {(!validation.valid || rendered.unresolved.length > 0) && viewMode === "rendered" && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--warn)]/30 bg-[var(--warn-soft)] px-3.5 py-2 text-xs text-[var(--warn)]">
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  {rendered.unresolved.length > 0 && (
                    <span>
                      Unfilled: <strong className="font-mono">{rendered.unresolved.join(", ")}</strong>
                    </span>
                  )}
                </span>
                {validation.issues.length > 0 && (
                  <span className="font-mono text-[11px] text-[var(--danger)]">
                    {validation.issues.length} validation{" "}
                    {validation.issues.length === 1 ? "issue" : "issues"}
                  </span>
                )}
              </div>
            )}

            <div className="overflow-x-auto p-4">
              {viewMode === "rendered" ? (
                <pre className="font-mono text-xs leading-relaxed">
                  {highlightedLines.map((lineTokens, lineIdx) => (
                    <div key={lineIdx} className="flex">
                      {showLineNumbers && (
                        <span className="mr-4 inline-block w-7 shrink-0 select-none text-right text-[10px] text-[var(--ink-muted)]/60 tabular-nums">
                          {lineIdx + 1}
                        </span>
                      )}
                      <span className="whitespace-pre-wrap break-words">
                        {lineTokens.length === 0 ? " " : lineTokens.map((tok, ti) => (
                          <span key={ti} className={HL_COLOR_CLASS[tok.kind]}>
                            {tok.value}
                          </span>
                        ))}
                      </span>
                    </div>
                  ))}
                </pre>
              ) : (
                <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-[var(--ink)]">
                  {tokens.map((tok, i) =>
                    tok.type === "text" ? (
                      <span key={i}>{tok.value}</span>
                    ) : tok.type === "builtin" ? (
                      <span
                        key={i}
                        className="rounded border border-[var(--sql)]/40 bg-[var(--sql-soft)] px-1 py-0.5 text-[var(--sql)]"
                      >
                        {tok.raw}
                      </span>
                    ) : tok.type === "control" ? (
                      <span
                        key={i}
                        className="rounded border border-[var(--warn)]/40 bg-[var(--warn-soft)] px-1 py-0.5 text-[var(--warn)]"
                      >
                        {tok.raw}
                      </span>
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

          {snippet.notes?.trim() && (
            <section className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-4">
              <div className="mb-1.5 font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Knowledge Notes
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--ink)]">
                {snippet.notes}
              </p>
            </section>
          )}
        </div>
      )}

      {/* Mode: Edit */}
      {mode === "edit" && (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {syntaxValidation && !syntaxValidation.valid && (
            <div className="space-y-1 rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-3 text-xs text-[var(--danger)]">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-3.5 w-3.5" />
                Template syntax issues ({syntaxValidation.issues.length})
              </div>
              {syntaxValidation.issues.map((issue, idx) => (
                <p key={idx} className="font-mono text-[11px]">
                  {issue.line ? `L${issue.line}: ` : ""}
                  {issue.message}
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1 sm:col-span-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Title
              </span>
              <input
                type="text"
                value={snippet.title}
                onChange={(e) => onUpdate(snippet.id, { title: e.target.value })}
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
                onChange={(e) => onUpdate(snippet.id, { language: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Folder (supports nested/path)
              </span>
              <input
                type="text"
                value={snippet.folder}
                onChange={(e) => onUpdate(snippet.id, { folder: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--ink)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Tags (comma separated)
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
                onChange={(e) => onUpdate(snippet.id, { description: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--ink)]"
              />
            </label>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  Template Body
                </span>
                <div className="flex flex-wrap gap-1">
                  {QUICK_INSERTS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() =>
                        onUpdate(snippet.id, {
                          body: `${snippet.body}${snippet.body.endsWith("\n") || !snippet.body ? "" : "\n"}${chip.value}`,
                        })
                      }
                      className="rounded border border-[var(--border)] bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                    >
                      + {chip.label}
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                aria-label="Template body"
                rows={10}
                value={snippet.body}
                onChange={(e) => onUpdate(snippet.id, { body: e.target.value })}
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-xs leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
              />
            </div>

            <label className="block space-y-1 sm:col-span-2">
              <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                Notes &amp; Context (exported to Obsidian)
              </span>
              <textarea
                rows={3}
                value={snippet.notes ?? ""}
                onChange={(e) => onUpdate(snippet.id, { notes: e.target.value })}
                placeholder="When to use this, caveats, links to related runbooks..."
                className="w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-2.5 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
          </div>

          {/* Save explicit revision */}
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3">
            <input
              type="text"
              value={revNote}
              onChange={(e) => setRevNote(e.target.value)}
              placeholder="Optional snapshot note (e.g. Added timeout flag)"
              className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => {
                onSaveRevision(snippet.id, revNote.trim() || undefined);
                setRevNote("");
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
            >
              <Save className="h-3.5 w-3.5" />
              Save Snapshot (v{(snippet.version ?? 1) + 1})
            </button>
          </div>
        </div>
      )}

      {/* Mode: History & Line Diff */}
      {mode === "history" && (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          {revisions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--border)] bg-[var(--bg)] p-8 text-center text-xs text-[var(--ink-muted)]">
              <p className="font-medium text-[var(--ink)]">No saved revisions yet</p>
              <p className="mt-1">
                Edits automatically snapshot every 30s, or click Save Snapshot in Edit mode.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_minmax(0,1fr)]">
              <div className="space-y-1.5">
                {revisions.map((rev) => {
                  const selected = activeRevision?.version === rev.version;
                  return (
                    <button
                      key={`${rev.version}-${rev.savedAt}`}
                      type="button"
                      onClick={() => setSelectedRevVersion(rev.version)}
                      className={`w-full rounded-md border p-2.5 text-left transition-colors ${
                        selected
                          ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                          : "border-[var(--border)] bg-[var(--bg)] hover:border-[var(--ink-muted)]"
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono text-[11px] font-semibold text-[var(--ink)]">
                        <span>v{rev.version}</span>
                        <span className="text-[10px] font-normal text-[var(--ink-muted)]">
                          {new Date(rev.savedAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-[var(--ink-muted)]">
                        {rev.message || rev.title}
                      </p>
                    </button>
                  );
                })}
              </div>

              {activeRevision && (
                <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-xs">
                    <div className="font-mono text-[11px]">
                      <strong className="text-[var(--ink)]">
                        v{activeRevision.version} → current (v{snippet.version ?? 1})
                      </strong>{" "}
                      <span className="ml-2 text-[var(--ok)]">+{diffStats.added}</span>{" "}
                      <span className="text-[var(--danger)]">−{diffStats.removed}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRestoreRevision(snippet.id, activeRevision.version)}
                      className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[var(--accent-hover)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Restore v{activeRevision.version}
                    </button>
                  </div>
                  <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
                    {diffLines.map((line, idx) => (
                      <div
                        key={idx}
                        className={`px-2 ${
                          line.kind === "add"
                            ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                            : line.kind === "remove"
                              ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                              : "text-[var(--ink-muted)]"
                        }`}
                      >
                        <span className="mr-2 inline-block w-3 select-none">
                          {line.kind === "add" ? "+" : line.kind === "remove" ? "−" : " "}
                        </span>
                        {line.text || " "}
                      </div>
                    ))}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
