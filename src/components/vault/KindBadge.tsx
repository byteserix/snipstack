import type { SnippetKind } from "@/lib/snipstack/types";

const KIND_STYLES: Record<SnippetKind, { label: string; style: string }> = {
  cli: {
    label: "CLI",
    style: "bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/25",
  },
  code: {
    label: "CODE",
    style:
      "bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/25",
  },
  prompt: {
    label: "PRMT",
    style: "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/25",
  },
  sql: {
    label: "SQL",
    style: "bg-[var(--sql-soft)] text-[var(--sql)] border-[var(--sql)]/25",
  },
};

export function KindBadge({ kind }: { kind: SnippetKind }) {
  const cfg = KIND_STYLES[kind];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded border px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider ${cfg.style}`}
    >
      {cfg.label}
    </span>
  );
}
