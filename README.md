# SnipStack

[![CI](https://github.com/byteserix/snipstack/actions/workflows/ci.yml/badge.svg)](https://github.com/byteserix/snipstack/actions/workflows/ci.yml)

**Local-first parameterized code snippet, CLI recipe, SQL query, and AI prompt vault with Obsidian Markdown export and CLI.**  
*Built by [ByteSerix](https://byteserix-hub.vercel.app).*

**Live App:** https://snipstack-chi.vercel.app

## Features

- **Parameterized Templates:** Write `{{var}}`, `{{var=default}}`, or `{{var|opt1|opt2}}` placeholders and fill them live with inputs and dropdowns before copying.
- **Fast Search & Operators:** Combine free-text search with `kind:`, `tag:`, `folder:`, `lang:`, and `is:pinned` inside the vault search bar or `Ctrl+K` quick jump.
- **Obsidian Ready:** Export any snippet as YAML-frontmatter Markdown (with variable table), launch `obsidian://new`, export a full vault archive, or import `.md` notes right back in.
- **12 Starter Snippets:** Practical CLI, Git, Docker, PostgreSQL, TypeScript, Go, and LLM prompt templates ready on first load.
- **CLI (`pnpm snipstack`):** List, render with `--var`, or export Markdown straight from your terminal.
- **100% Local-First:** Stored in browser `localStorage` (`snipstack/v1`), zero accounts, zero telemetry.

## Quick Start

```bash
pnpm install
pnpm dev
```

### CLI Usage

```bash
pnpm snipstack list --kind cli
pnpm snipstack render kill-port --var port=8080 --var signal=KILL
pnpm snipstack export-md strict-code-review --out review-prompt.md
```

### Verification

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## License

MIT — © 2026 ByteSerix
