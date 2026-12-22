"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  Check,
  Copy,
  Download,
  FileUp,
  GitBranch,
  History,
  RotateCcw,
  Share2,
} from "lucide-react";
import { useVaultStore } from "@/components/providers/VaultStoreProvider";
import { buildGitSyncCommands } from "@/lib/snipstack/gitSync";
import {
  exportObsidianMoc,
  exportVaultToMarkdownBundle,
  parseMarkdownBundle,
} from "@/lib/snipstack/markdown";
import {
  createSharePack,
  encodeSharePackToHash,
  parseSharePackJson,
} from "@/lib/snipstack/share";
import { exportVaultToZip, importVaultFromZip } from "@/lib/snipstack/zip";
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
  const {
    vault,
    importSnippets,
    importSharePack,
    updateObsidianConfig,
    resetToStarter,
  } = useVaultStore();

  const [jsonText, setJsonText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [jsonStatus, setJsonStatus] = useState<string | null>(null);
  const [zipStatus, setZipStatus] = useState<string | null>(null);

  const [mdText, setMdText] = useState(SAMPLE_MD);
  const [mdStatus, setMdStatus] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const [repoDir, setRepoDir] = useState("./snipstack-vault");
  const [remoteUrl, setRemoteUrl] = useState("git@github.com:you/snipstack-vault.git");
  const [branch, setBranch] = useState("main");
  const [copiedCmds, setCopiedCmds] = useState(false);

  const mdPreview = useMemo(() => parseMarkdownBundle(mdText), [mdText]);
  const obsidian = vault.obsidian ?? {
    vaultName: "",
    rootFolder: "SnipStack",
    includeRelatedLinks: true,
  };
  const mocPreview = useMemo(
    () => exportObsidianMoc(vault, obsidian.rootFolder || "SnipStack"),
    [vault, obsidian.rootFolder]
  );
  const gitCommands = useMemo(
    () =>
      buildGitSyncCommands({
        repoDir,
        remoteUrl,
        branch,
        vaultFile: "vault.snipstack.json",
      }),
    [repoDir, remoteUrl, branch]
  );

  const downloadBlob = (filename: string, blob: Blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadText = (filename: string, content: string, mime: string) => {
    downloadBlob(filename, new Blob([content], { type: mime }));
  };

  const handleExportZip = (includeGitFiles = false) => {
    const bytes = exportVaultToZip(vault, { obsidian, includeGitFiles });
    downloadBlob(
      includeGitFiles ? "snipstack-git-vault.zip" : "snipstack-vault.zip",
      new Blob([bytes.slice().buffer], { type: "application/zip" })
    );
    setExportStatus(
      includeGitFiles
        ? "Exported Git-ready ZIP archive (JSON + MOC + folder Markdown + README)."
        : "Exported ZIP archive (vault.snipstack.json + Obsidian MOC + Markdown notes)."
    );
  };

  const handleSharePackCopy = async () => {
    const pack = createSharePack(vault.snippets, vault.name);
    const hash = encodeSharePackToHash(pack);
    const url = `${window.location.origin}/${hash}`;
    try {
      await navigator.clipboard.writeText(url);
      setExportStatus("Copied shareable #share= link to clipboard.");
    } catch {
      downloadText(
        "snipstack-pack.snippack.json",
        JSON.stringify(pack, null, 2) + "\n",
        "application/json"
      );
      setExportStatus("Downloaded .snippack.json share pack.");
    }
  };

  const handleJsonImport = () => {
    const pack = parseSharePackJson(jsonText);
    if (pack) {
      const count = importSharePack(pack, importMode);
      setJsonStatus(`Imported ${count} snippet(s) from share pack "${pack.collectionName}".`);
      setJsonText("");
      return;
    }
    try {
      const parsed = JSON.parse(jsonText) as VaultDocument;
      if (
        (parsed?.schemaVersion !== "snipstack/v1" &&
          parsed?.schemaVersion !== "snipstack/v2") ||
        !Array.isArray(parsed.snippets)
      ) {
        setJsonStatus("Invalid file: expected snipstack/v1, v2, or snipstack-share/v1.");
        return;
      }
      const count = importSnippets(parsed.snippets, importMode, "JSON backup");
      setJsonStatus(`Imported ${count} snippet(s) using ${importMode} mode.`);
      setJsonText("");
    } catch {
      setJsonStatus("Could not parse JSON. Check formatting and try again.");
    }
  };

  const handleZipUpload = async (file: File) => {
    try {
      const ab = await file.arrayBuffer();
      const result = await importVaultFromZip(new Uint8Array(ab));
      if (result.snippets.length === 0) {
        setZipStatus("No valid JSON or Markdown snippets found inside ZIP.");
        return;
      }
      const count = importSnippets(result.snippets, importMode, `ZIP (${result.source})`);
      setZipStatus(
        `Imported ${count} snippet(s) from "${file.name}" (${result.source}).`
      );
    } catch (err) {
      setZipStatus(err instanceof Error ? err.message : "Could not read ZIP file.");
    }
  };

  const handleMdImport = () => {
    if (mdPreview.length === 0) {
      setMdStatus("Enter Markdown content with a fenced code block first.");
      return;
    }
    importSnippets(mdPreview, "merge", "Markdown");
    setMdStatus(`Imported ${mdPreview.length} snippet(s) from Markdown.`);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
      <div className="border-b border-[var(--border)] pb-6">
        <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
          Portability &amp; Sync
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Import, Export, Git Sync &amp; Obsidian
        </h1>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Export portable JSON, Markdown bundles, PKZIP archives, or{" "}
          <code className="font-mono">snipstack-share/v1</code> packs — and sync directly
          with Git or your Obsidian vault.
        </p>
      </div>

      {/* Export Section */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
          Export Vault ({vault.snippets.length} snippets)
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          All exports run 100% locally in your browser with zero uploads.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              downloadText(
                "snipstack-vault.snipstack.json",
                JSON.stringify(vault, null, 2) + "\n",
                "application/json"
              );
              setExportStatus("Exported .snipstack.json backup.");
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            Export .snipstack.json
          </button>
          <button
            type="button"
            onClick={() => handleExportZip(false)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Archive className="h-3.5 w-3.5" />
            Export ZIP Archive
          </button>
          <button
            type="button"
            onClick={() => {
              downloadText(
                "snipstack-vault.md",
                exportVaultToMarkdownBundle(vault),
                "text/markdown;charset=utf-8"
              );
              setExportStatus("Exported Markdown bundle.");
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            Markdown Bundle
          </button>
          <button
            type="button"
            onClick={() => {
              const pack = createSharePack(vault.snippets, vault.name);
              downloadText(
                "snipstack-pack.snippack.json",
                JSON.stringify(pack, null, 2) + "\n",
                "application/json"
              );
              setExportStatus("Exported .snippack.json share pack.");
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Share2 className="h-3.5 w-3.5" />
            .snippack.json
          </button>
          <button
            type="button"
            onClick={handleSharePackCopy}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy #share Link
          </button>
          <button
            type="button"
            onClick={() => {
              resetToStarter();
              setExportStatus("Vault reset to the 12 starter snippets.");
              setMdStatus(null);
              setJsonStatus(null);
              setZipStatus(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--danger)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Starter
          </button>
        </div>

        {/* ZIP Import drop row */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-dashed border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-xs">
          <span className="text-[var(--ink-muted)]">
            Import a <code className="font-mono">.zip</code> archive containing JSON or Markdown notes:
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]">
            <FileUp className="h-3.5 w-3.5" />
            <span>Load .zip</span>
            <input
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) await handleZipUpload(file);
              }}
            />
          </label>
        </div>

        {(exportStatus || zipStatus) && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--ok)]">
            <Check className="h-3.5 w-3.5" />
            {zipStatus || exportStatus}
          </p>
        )}
      </section>

      {/* Git Vault Sync */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="inline-flex items-center gap-2 font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
              <GitBranch className="h-4 w-4 text-[var(--accent)]" />
              Git Vault Sync
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Version your personal knowledge vault in a private or team Git repository via CLI.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleExportZip(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Archive className="h-3.5 w-3.5" />
            Download Git-Ready ZIP
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block space-y-1 text-xs">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">Local Repo Dir</span>
            <input
              type="text"
              value={repoDir}
              onChange={(e) => setRepoDir(e.target.value)}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">Remote URL</span>
            <input
              type="text"
              value={remoteUrl}
              onChange={(e) => setRemoteUrl(e.target.value)}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">Branch</span>
            <input
              type="text"
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </label>
        </div>

        <div className="relative mt-3 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg)]">
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard?.writeText(gitCommands.join("\n"));
              setCopiedCmds(true);
              setTimeout(() => setCopiedCmds(false), 1800);
            }}
            className="absolute top-2 right-2 inline-flex items-center gap-1 rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            {copiedCmds ? <Check className="h-3 w-3 text-[var(--ok)]" /> : <Copy className="h-3 w-3" />}
            {copiedCmds ? "Copied" : "Copy"}
          </button>
          <pre className="overflow-x-auto p-3.5 pr-20 font-mono text-[11px] leading-relaxed text-[var(--ink)]">
            {gitCommands.join("\n")}
          </pre>
        </div>
      </section>

      {/* Obsidian Integration */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
          Obsidian Integration &amp; MOC
        </h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
          Configure your Obsidian vault target so <code className="font-mono">obsidian://</code> links,
          auto-related wikilinks, and <code className="font-mono">00-SnipStack-Index.md</code> match your folder layout.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block space-y-1 text-xs">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">Vault Name</span>
            <input
              type="text"
              value={obsidian.vaultName}
              placeholder="e.g. Obsidian Vault"
              onChange={(e) => updateObsidianConfig({ vaultName: e.target.value })}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="block space-y-1 text-xs">
            <span className="font-mono text-[10px] text-[var(--ink-muted)] uppercase">Root Folder</span>
            <input
              type="text"
              value={obsidian.rootFolder}
              onChange={(e) => updateObsidianConfig({ rootFolder: e.target.value })}
              className="w-full rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="flex items-end gap-2 pb-1.5 text-xs">
            <input
              type="checkbox"
              checked={obsidian.includeRelatedLinks}
              onChange={(e) =>
                updateObsidianConfig({ includeRelatedLinks: e.target.checked })
              }
              className="accent-[var(--accent)]"
            />
            <span>Auto-link related [[notes]]</span>
          </label>
        </div>

        <pre className="mt-3 max-h-48 overflow-auto rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink-muted)]">
          {mocPreview}
        </pre>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadText(
                "00-SnipStack-Index.md",
                mocPreview,
                "text/markdown;charset=utf-8"
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            <Download className="h-3.5 w-3.5" />
            Download Index MOC
          </button>
          <code className="rounded bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink-muted)]">
            pnpm snipstack obsidian-sync ~/ObsidianVault/{obsidian.rootFolder || "SnipStack"}
          </code>
        </div>
      </section>

      {/* Import Obsidian Markdown */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
              Import Obsidian / Markdown (Single or Bundle)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Supports YAML frontmatter notes and multi-snippet SnipStack Markdown bundles.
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
          rows={8}
          className="mt-3 w-full rounded-md border border-[var(--border)] bg-[var(--bg)] p-3 font-mono text-[11px] leading-relaxed text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none"
        />

        {mdPreview.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs">
            <div className="min-w-0">
              <strong className="text-[var(--ink)]">
                Detected {mdPreview.length} snippet{mdPreview.length === 1 ? "" : "s"}
              </strong>{" "}
              <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                ({mdPreview[0].title}
                {mdPreview.length > 1 ? ` + ${mdPreview.length - 1} more` : ""})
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

      {/* Import JSON Backup or Share Pack */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
              Import .snipstack.json or .snippack.json
            </h2>
            <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
              Accepts <code className="font-mono">snipstack/v1</code>,{" "}
              <code className="font-mono">snipstack/v2</code>, and{" "}
              <code className="font-mono">snipstack-share/v1</code> packs.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="JSON import mode"
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as "merge" | "replace")}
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
          placeholder='Paste {"schemaVersion": "snipstack/v1", ...} or {"format": "snipstack-share/v1", ...}'
          rows={5}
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

      {/* Recent Vault Changelog */}
      {(vault.changelog?.length ?? 0) > 0 && (
        <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="inline-flex items-center gap-2 font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
            <History className="h-4 w-4 text-[var(--accent)]" />
            Vault Change History ({vault.changelog?.length})
          </h2>
          <ul className="mt-3 divide-y divide-[var(--border)] text-xs">
            {(vault.changelog ?? []).slice(0, 12).map((evt) => (
              <li key={evt.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="inline-flex items-center gap-2">
                  <span className="rounded bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--ink-muted)]">
                    {evt.action}
                  </span>
                  <span className="text-[var(--ink)]">{evt.summary}</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                  {new Date(evt.at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
