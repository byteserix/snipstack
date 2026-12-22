"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { OPEN_PALETTE_EVENT } from "@/components/layout/Topbar";
import { useVaultStore } from "@/components/providers/VaultStoreProvider";
import { searchSnippetsWithMeta } from "@/lib/snipstack/search";

export function CommandPalette() {
  const router = useRouter();
  const { vault, setSelectedId } = useVaultStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIdx(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(
    () =>
      searchSnippetsWithMeta(vault.snippets, query, "pinned", {
        fuzzy: true,
      }).slice(0, 10),
    [vault.snippets, query]
  );

  if (!open) return null;

  const selectItem = (id: string) => {
    setSelectedId(id);
    setOpen(false);
    router.push("/");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Snippet quick jump"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 px-4 pt-[12vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActiveIdx((i) => Math.min(results.length - 1, i + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActiveIdx((i) => Math.max(0, i - 1));
          } else if (e.key === "Enter" && results[activeIdx]) {
            e.preventDefault();
            selectItem(results[activeIdx].snippet.id);
          }
        }}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-3.5 py-2.5">
          <Search className="h-4 w-4 text-[var(--ink-muted)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
            placeholder='Fuzzy search, "phrase", kind:cli, -tag:draft, has:vars...'
            className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:outline-none"
          />
          <kbd className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--ink-muted)]">
            Esc
          </kbd>
        </div>

        <ul className="max-h-80 overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <li className="px-3 py-8 text-center text-xs text-[var(--ink-muted)]">
              No snippets match &ldquo;{query}&rdquo;.
            </li>
          ) : (
            results.map((res, idx) => {
              const item = res.snippet;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => selectItem(item.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-xs ${
                      idx === activeIdx
                        ? "bg-[var(--accent-soft)] text-[var(--ink)]"
                        : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-[var(--ink)]">
                          {item.title}
                        </span>
                        <span className="font-mono text-[9px] text-[var(--ink-muted)]">
                          v{item.version ?? 1}
                        </span>
                        {(res.matchType === "fuzzy" || res.matchType === "phrase") && (
                          <span className="rounded bg-[var(--warn-soft)] px-1 font-mono text-[9px] font-semibold text-[var(--warn)] uppercase">
                            {res.matchType}
                          </span>
                        )}
                      </div>
                      <div className="truncate font-mono text-[10px] text-[var(--ink-muted)]">
                        {item.kind} · {item.language} · {item.folder}
                        {res.excerpt ? ` · ${res.excerpt}` : ""}
                      </div>
                    </div>
                    {idx === activeIdx && (
                      <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
