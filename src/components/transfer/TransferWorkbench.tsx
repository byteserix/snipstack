"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Download, FileUp, RotateCcw } from "lucide-react";
import { useVaultStore } from "@/components/providers/VaultStoreProvider";
import {
  exportVaultToMarkdownBundle,
  parseMarkdownSnippet,
} from "@/lib/snipstack/markdown";
import type { VaultDocument } from "@/lib/snipstack/types";

const SAMPLE_MD = `---
title: Check SSL Certificate Expiry
slug: ssl-expiry-check
kind: cli
language: bash
folder: docker-linux
tags:
  - ssl
  - networking
---

Print the certificate expiration date for any hostname.

\`\`\`bash
echo | openssl s_client -servername {{host=example.com}} -connect {{host=example.com}}:443 2>/dev/null | openssl x509 -noout -dates
\`\`\``;

export function TransferWorkbench() {
  const router = useRouter();
  const { vault, importSnippets, resetToStarter } = useVaultStore();

  const [jsonText, setJsonText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [jsonStatus, setJsonStatus] = useState<string | null>(null);

  const [mdText, setMdText] = useState(SAMPLE_MD);
  const [mdStatus, setMdStatus] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const mdPreview = useMemo(() => parseMarkdownSnippet(mdText), [mdText]);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleJsonImport = () => {
    try {
      const parsed = JSON.parse(jsonText) as VaultDocument;
      if (
        parsed?.schemaVersion !== "snipstack/v1" ||
        !Array.isArray(parsed.snippets)
      ) {
        setJsonStatus("Invalid file: expected schemaVersion 'snipstack/v1'.");
        return;
      }
      const count = importSnippets(parsed.snippets, importMode);
      setJsonStatus(
        `Imported ${count} snippet(s) using ${importMode} mode.`
      );
      setJsonText("");
    } catch {
      setJsonStatus("Could not parse JSON. Check formatting and try again.");
    }
  };

  const handleMdImport = () => {
    if (!mdPreview) {
      setMdStatus("Enter Markdown content with a fenced code block first.");
      return;
    }
    importSnippets([mdPreview], "merge");
    setMdStatus(`Added "${mdPreview.title}" to your vault.`);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div className="border-b border-[var(--border)] pb-6">
        <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
          Portability
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Import, Export &amp; Obsidian Sync
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Your vault belongs to you. Export portable JSON or Markdown bundles,
          or import Obsidian notes directly in the browser.
        </p>
      </div>

      {/* Export Section */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
          Export Vault ({vault.snippets.length} snippets)
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Download a versioned <code className="font-mono">snipstack/v1</code>{" "}
          JSON backup or a single portable Markdown archive.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                "snipstack-vault.snipstack.json",
                JSON.stringify(vault, null, 2) + "\n",
                "application/json"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export .snipstack.json
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                "snipstack-vault.md",
                exportVaultToMarkdownBundle(vault),
                "text/markdown;charset=utf-8"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown Bundle
          </button>
          <button
            type="button"
            onClick={() => {
              resetToStarter();
              setExportStatus("Vault reset to the 12 starter snippets.");
              setMdStatus(null);
              setJsonStatus(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--danger)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Starter Vault
          </button>
        </div>
        {exportStatus && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--ok)]">
            <Check className="h-3.5 w-3.5" />
            {exportStatus}
          </p>
        )}
      </section>

      {/* Import Obsidian Markdown */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
              Import Obsidian / Markdown Note
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Reads optional YAML frontmatter plus the first fenced code block.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)] hover:border-[var(--accent)]">
            <FileUp className="h-3.5 w-3.5" />
            <span>Load .md file</span>
            <input
              type="file"
              accept=".md,.markdown,.txt"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setMdText(await file.text());
                setMdStatus(null);
              }}
            />
          </label>
        </div>

        <textarea
          aria-label="Markdown snippet input"
          value={mdText}
          onChange={(e) => {
            setMdText(e.target.value);
            setMdStatus(null);
          }}
          rows={10}
          className="mt-3 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
        />

        {mdPreview && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs">
            <div className="min-w-0">
              <strong className="text-[var(--ink)]">{mdPreview.title}</strong>{" "}
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                ({mdPreview.kind} · {mdPreview.language} · {mdPreview.folder})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleMdImport}
                className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
              >
                Add to Vault
              </button>
              <button
                type="button"
                onClick={() => router.push("/")}
                className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)]"
              >
                Open Vault
              </button>
            </div>
          </div>
        )}

        {mdStatus && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-[var(--ok)]">
            <Check className="h-3.5 w-3.5" />
            {mdStatus}
          </p>
        )}
      </section>

      {/* Import JSON Vault */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
              Import .snipstack.json Backup
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Merge updates existing slugs without wiping your other snippets.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="JSON import mode"
              value={importMode}
              onChange={(e) =>
                setImportMode(e.target.value as "merge" | "replace")
              }
              className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
            >
              <option value="merge">Merge by slug</option>
              <option value="replace">Replace entire vault</option>
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--ink)] hover:border-[var(--accent)]">
              <FileUp className="h-3.5 w-3.5" />
              <span>Load .json</span>
              <input
                type="file"
                accept=".json"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setJsonText(await file.text());
                  setJsonStatus(null);
                }}
              />
            </label>
          </div>
        </div>

        <textarea
          aria-label="JSON vault backup input"
          value={jsonText}
          onChange={(e) => {
            setJsonText(e.target.value);
            setJsonStatus(null);
          }}
          placeholder='Paste {"schemaVersion": "snipstack/v1", ...} here...'
          rows={6}
          className="mt-3 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
        />

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--ink-muted)]">{jsonStatus}</span>
          <button
            type="button"
            disabled={!jsonText.trim()}
            onClick={handleJsonImport}
            className="rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-40"
          >
            Import JSON
          </button>
        </div>
      </section>
    </div>
  );
}
