import type { Metadata } from "next";
import Link from "next/link";
import { ByteSerixMark } from "@/components/brand/ByteSerixMark";

export const metadata: Metadata = {
  title: "CLI & Docs",
};

const SYNTAX_ROWS = [
  {
    syntax: "{{port}}",
    kind: "Required",
    desc: "Prompts for a value and highlights an unresolved warning until filled.",
  },
  {
    syntax: "{{port=3000}}",
    kind: "Default",
    desc: "Pre-fills with 3000 and falls back automatically when left empty.",
  },
  {
    syntax: "{{signal|TERM|KILL}}",
    kind: "Dropdown",
    desc: "Renders a selector with TERM as default and KILL as alternative.",
  },
];

const CLI_EXAMPLES = [
  {
    title: "List snippets by kind or tag",
    command: "pnpm snipstack list --kind cli",
    note: "Reads your vault JSON via --file or falls back to the 12 built-in starter snippets.",
  },
  {
    title: "Render parameterized snippet to stdout",
    command: "pnpm snipstack render kill-port --var port=8080 --var signal=KILL",
    note: "Pipe directly to your clipboard or shell with deterministic variable replacement.",
  },
  {
    title: "Export Obsidian Markdown note",
    command: "pnpm snipstack export-md strict-code-review --out review-prompt.md",
    note: "Includes YAML frontmatter, variable table, and fenced code block.",
  },
];

const SIBLING_PROJECTS = [
  {
    name: "ByteSerix Hub & DevToolbox",
    url: "https://byteserix-hub.vercel.app",
    role: "All projects home & 8 browser-local dev tools",
  },
  {
    name: "Schemata",
    url: "https://schemata-olive.vercel.app",
    role: "Visual ER canvas, 5-target codegen & migration diff",
  },
  {
    name: "Roadmap (roadpress)",
    url: "https://byteserix-roadmap.vercel.app",
    role: "Obsidian Markdown → HTML, JSON, RSS 2.0 & Release MD",
  },
  {
    name: "Env (serixenv)",
    url: "https://byteserix-env.vercel.app",
    role: "Zero-dep Go CLI/TUI environment doctor & drift inspector",
  },
  {
    name: "API (serixapi)",
    url: "https://byteserix-api.vercel.app",
    role: "Git-native .http runner, webhook catcher & mock server",
  },
  {
    name: "Focus (serixfocus)",
    url: "https://byteserix-focus.vercel.app",
    role: "Minimal focus chronometer & Obsidian daily logger",
  },
];

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6">
      <div className="border-b border-[var(--border)] pb-6">
        <p className="font-mono text-[10px] font-semibold tracking-wider text-[var(--accent)] uppercase">
          Reference
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Placeholder Syntax, CLI &amp; Spec
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
          SnipStack keeps reusable commands, SQL queries, code templates, and AI
          prompts searchable, parameterized, and plain-text portable — 100%
          local with zero cloud lock-in.
        </p>
      </div>

      {/* Placeholder Syntax */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          Placeholder Syntax
        </h2>
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[440px] text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--bg)] font-mono text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              <tr>
                <th className="px-4 py-2.5">Syntax</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Behavior</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {SYNTAX_ROWS.map((row) => (
                <tr key={row.syntax}>
                  <td className="px-4 py-3 font-mono font-medium text-[var(--accent)]">
                    {row.syntax}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[var(--ink)]">
                    {row.kind}
                  </td>
                  <td className="px-4 py-3 text-[var(--ink-muted)]">
                    {row.desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Search Operators */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
          Search Operators
        </h2>
        <p className="mt-1 text-xs text-[var(--ink-muted)]">
          Combine filters directly inside the vault search bar or{" "}
          <kbd className="rounded border border-[var(--border)] bg-[var(--bg)] px-1 font-mono text-[10px]">
            Ctrl K
          </kbd>{" "}
          quick jump:
        </p>
        <div className="mt-3 flex flex-wrap gap-2 font-mono text-xs">
          {["kind:cli", "kind:sql", "tag:postgres", "folder:git-ops", "lang:go", "is:pinned"].map(
            (op) => (
              <code
                key={op}
                className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-[var(--ink)]"
              >
                {op}
              </code>
            )
          )}
        </div>
      </section>

      {/* CLI Examples */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          CLI Commands
        </h2>
        {CLI_EXAMPLES.map((item) => (
          <div
            key={item.title}
            className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]"
          >
            <div className="border-b border-[var(--border)] px-4 py-2 text-xs font-semibold text-[var(--ink)]">
              {item.title}
            </div>
            <div className="overflow-x-auto bg-[var(--bg)] px-4 py-3 font-mono text-xs text-[var(--ink)]">
              <code>{item.command}</code>
            </div>
            <p className="px-4 py-2.5 text-xs text-[var(--ink-muted)]">
              {item.note}
            </p>
          </div>
        ))}
      </section>

      {/* Solo Developer ByteSerix Grid */}
      <section className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2">
          <ByteSerixMark className="h-4 w-4 text-[var(--ink)]" />
          <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
            Built by ByteSerix
          </h2>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-muted)]">
          ByteSerix is my solo-developer name for open-source, local-first apps
          and utilities. Other projects shipped under the same roof:
        </p>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {SIBLING_PROJECTS.map((proj) => (
            <a
              key={proj.url}
              href={proj.url}
              target="_blank"
              rel="noreferrer"
              className="rounded border border-[var(--border)] bg-[var(--bg)] p-3 transition-colors hover:border-[var(--accent)]"
            >
              <div className="text-xs font-semibold text-[var(--ink)]">
                {proj.name}
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                {proj.role}
              </div>
            </a>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-xs">
          <Link
            href="/"
            className="rounded-md bg-[var(--accent)] px-3 py-1.5 font-medium text-white hover:bg-[var(--accent-hover)]"
          >
            Open Vault
          </Link>
          <Link
            href="/transfer"
            className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 font-medium text-[var(--ink)] hover:border-[var(--accent)]"
          >
            Import / Export
          </Link>
        </div>
      </section>
    </div>
  );
}
