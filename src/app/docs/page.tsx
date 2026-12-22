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
    syntax: "{{port:number=3000}}",
    kind: "Typed Default",
    desc: "Supports :number, :email, :url, :required, and :regex(pattern) validation.",
  },
  {
    syntax: "{{signal|TERM|KILL}}",
    kind: "Dropdown",
    desc: "Renders a selector with TERM as default and KILL as alternative.",
  },
  {
    syntax: "{{name -> trim -> kebab}}",
    kind: "Transform",
    desc: "Chained transforms: upper, lower, kebab, snake, camel, pascal, trim, quote.",
  },
  {
    syntax: "{{#if verbose}}--verbose{{/if}}",
    kind: "Conditional",
    desc: "Includes or omits blocks based on a flag variable. Also supports {{#else}} and {{#unless}}.",
  },
  {
    syntax: "{{$date}} · {{$iso}} · {{$uuid}}",
    kind: "Built-ins",
    desc: "Dynamically resolves current ISO date, timestamp, or UUID v4 on render.",
  },
];

const SEARCH_OPS = [
  { op: '"kill port"', desc: "Exact quoted phrase match across title, body, description, and notes." },
  { op: "posgres", desc: "Typo-tolerant fuzzy search (bounded Levenshtein + subsequence)." },
  { op: "-tag:draft -kind:prompt", desc: "Exclude tags, kinds, folders, or free-text terms." },
  { op: "has:vars · has:history", desc: "Filter snippets containing template variables or saved revisions." },
  { op: "folder:backend", desc: "Prefix-matches nested folders like backend/postgres." },
];

const CLI_EXAMPLES = [
  {
    title: "Fuzzy search your vault",
    command: "pnpm snipstack search posgres",
    note: "Returns ranked matches with match type (exact / phrase / fuzzy) and excerpts.",
  },
  {
    title: "Validate template syntax (CI-ready)",
    command: "pnpm snipstack validate --file vault.snipstack.json",
    note: "Exits non-zero on unclosed braces, unmatched conditionals, or invalid regex patterns.",
  },
  {
    title: "Render parameterized snippet",
    command: "pnpm snipstack render kill-port --var port=8080 --var signal=KILL",
    note: "Supports transforms, typed validation, conditionals, and built-in tokens.",
  },
  {
    title: "Export ZIP archive (JSON + Obsidian MOC + Markdown)",
    command: "pnpm snipstack export-zip --out backup.zip",
    note: "Produces a standard PKZIP archive ready for backup or Obsidian.",
  },
  {
    title: "Sync with Obsidian folder",
    command: "pnpm snipstack obsidian-sync ~/ObsidianVault/SnipStack --file vault.snipstack.json",
    note: "Writes nested Markdown notes + 00-SnipStack-Index.md. Pass --pull to merge edits back.",
  },
  {
    title: "Git-backed vault sync",
    command: 'pnpm snipstack git-sync push ./my-vault --file vault.snipstack.json --message "sync"',
    note: "Supports init, status, push, and pull with revision-aware merging.",
  },
  {
    title: "Create shareable pack / #share URL",
    command: "pnpm snipstack share kill-port pg-table-sizes --url",
    note: "Outputs canonical snipstack-share/v1 JSON or compact #share= URL hash.",
  },
];

const AUTOCOMPLETE_SNIPPETS = [
  { shell: "Bash", cmd: 'eval "$(pnpm snipstack completion bash)"' },
  { shell: "Zsh", cmd: 'eval "$(pnpm snipstack completion zsh)"' },
  { shell: "Fish", cmd: "pnpm snipstack completion fish | source" },
  { shell: "PowerShell", cmd: "pnpm snipstack completion powershell | Out-String | Invoke-Expression" },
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
    role: "Visual ER canvas, 4-dialect SQL, introspection & migrations",
  },
  {
    name: "Slatework",
    url: "https://slatework-coral.vercel.app",
    role: "Visual knowledge workspace, Yjs CRDT, culling & PDF 1.4 export",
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
    role: "Git-native API & CI testing CLI, webhooks, WS/SSE & Workbench",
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
          Reference · v2.0
        </p>
        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--ink)]">
          Template Syntax, Search, CLI &amp; Autocomplete
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--ink-muted)]">
          SnipStack v2.0 turns reusable code, SQL queries, terminal commands, and AI
          prompts into a versioned, searchable, Git-syncable personal developer knowledge vault.
        </p>
      </div>

      {/* Placeholder Syntax */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          Template Engine v2 Syntax
        </h2>
        <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full min-w-[520px] text-left text-xs">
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
                  <td className="px-4 py-3 text-[var(--ink-muted)]">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Search Operators */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          Full-Text &amp; Fuzzy Search Operators
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SEARCH_OPS.map((item) => (
            <div
              key={item.op}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs"
            >
              <code className="font-mono font-semibold text-[var(--accent)]">{item.op}</code>
              <p className="mt-1 text-[var(--ink-muted)]">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CLI Examples */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          CLI Reference
        </h2>
        <div className="space-y-3">
          {CLI_EXAMPLES.map((item) => (
            <div
              key={item.title}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="text-xs font-semibold text-[var(--ink)]">{item.title}</div>
              <pre className="mt-2 overflow-x-auto rounded border border-[var(--border)] bg-[var(--bg)] px-3 py-2 font-mono text-xs text-[var(--accent)]">
                {item.command}
              </pre>
              <p className="mt-2 text-xs text-[var(--ink-muted)]">{item.note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Shell Autocomplete */}
      <section className="space-y-3">
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-[var(--ink)]">
          Shell Autocomplete Setup
        </h2>
        <p className="text-xs text-[var(--ink-muted)]">
          Dynamic completions return live snippet slugs, subcommands, flags, and{" "}
          <code className="font-mono">--var &lt;name&gt;=</code> options via{" "}
          <code className="font-mono">snipstack __complete</code>.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {AUTOCOMPLETE_SNIPPETS.map((s) => (
            <div
              key={s.shell}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5"
            >
              <div className="text-[11px] font-semibold text-[var(--ink)]">{s.shell}</div>
              <pre className="mt-1.5 overflow-x-auto rounded border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--ink)]">
                {s.cmd}
              </pre>
            </div>
          ))}
        </div>
      </section>

      {/* Sibling projects */}
      <section className="space-y-3 border-t border-[var(--border)] pt-6">
        <div className="flex items-center gap-2">
          <ByteSerixMark className="h-4 w-4 text-[var(--byteserix-mark)]" />
          <h2 className="font-[var(--font-display)] text-base font-semibold text-[var(--ink)]">
            More Projects by ByteSerix
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SIBLING_PROJECTS.map((proj) => (
            <a
              key={proj.url}
              href={proj.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs transition-colors hover:border-[var(--accent)]"
            >
              <div className="font-semibold text-[var(--ink)]">{proj.name}</div>
              <div className="mt-0.5 text-[var(--ink-muted)]">{proj.role}</div>
            </a>
          ))}
        </div>
        <div className="pt-2 text-xs text-[var(--ink-muted)]">
          <Link href="/" className="text-[var(--accent)] hover:underline">
            ← Back to Vault
          </Link>
        </div>
      </section>
    </div>
  );
}
