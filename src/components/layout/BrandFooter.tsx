import Link from "next/link";
import { ByteSerixMark } from "@/components/brand/ByteSerixMark";

export function BrandFooter() {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-3 px-4 py-4 text-xs text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a
            href="https://byteserix-hub.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
          >
            <ByteSerixMark className="h-3.5 w-3.5" />
            <span>by ByteSerix</span>
          </a>
          <span className="hidden text-[var(--border)] sm:inline">|</span>
          <span className="font-mono text-[11px]">snipstack/v1 · MIT License</span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Link href="/" className="hover:text-[var(--ink)]">
            Vault
          </Link>
          <Link href="/transfer" className="hover:text-[var(--ink)]">
            Import / Export
          </Link>
          <Link href="/docs" className="hover:text-[var(--ink)]">
            CLI &amp; Docs
          </Link>
          <a
            href="https://schemata-olive.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[var(--ink)]"
          >
            Schemata
          </a>
          <a
            href="https://byteserix-hub.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[var(--ink)]"
          >
            All Projects
          </a>
          <a
            href="https://github.com/byteserix/snipstack"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[var(--ink)]"
          >
            GitHub
          </a>
        </div>
      </div>
    </footer>
  );
}
