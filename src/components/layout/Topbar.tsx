"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Moon, Search, Sun } from "lucide-react";
import { SnipStackMark } from "@/components/brand/SnipStackMark";
import { useTheme } from "@/components/providers/ThemeProvider";

export const OPEN_PALETTE_EVENT = "snipstack:open-palette";

const NAV_ITEMS = [
  { href: "/", label: "Vault", short: "Vault" },
  { href: "/transfer", label: "Import / Export", short: "Transfer" },
  { href: "/docs", label: "CLI & Docs", short: "Docs" },
];

export function Topbar() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 h-14 border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex h-full max-w-[1680px] items-center justify-between gap-2 px-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded text-[var(--ink)] hover:opacity-85"
          >
            <SnipStackMark className="h-6 w-6 shrink-0" />
            <span className="font-[var(--font-display)] text-base font-semibold tracking-tight">
              SnipStack
            </span>
          </Link>

          <a
            href="https://byteserix-hub.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center border-l border-[var(--border)] pl-3 font-mono text-[10px] tracking-wider text-[var(--ink-muted)] uppercase hover:text-[var(--ink)] md:inline-flex"
          >
            by ByteSerix
          </a>

          <nav aria-label="Primary" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:px-2.5 ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  <span className="hidden sm:inline">{item.label}</span>
                  <span className="sm:hidden">{item.short}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT))}
            aria-label="Open command palette"
            className="hidden items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--ink-muted)] transition-colors hover:border-[var(--accent)] hover:text-[var(--ink)] sm:inline-flex"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Quick jump</span>
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 font-mono text-[10px]">
              Ctrl K
            </kbd>
          </button>

          <span className="hidden items-center gap-1.5 rounded border border-[var(--border)] bg-[var(--surface-muted)] px-2 py-1 font-mono text-[10px] font-medium tracking-wider text-[var(--ink-muted)] xl:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--ok)]" />
            LOCAL · 0 KB SENT
          </span>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] transition-colors hover:bg-[var(--surface-muted)]"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
