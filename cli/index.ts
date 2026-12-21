import fs from "node:fs";
import path from "node:path";
import { exportSnippetToObsidianMd } from "../src/lib/snipstack/markdown";
import { createStarterVault } from "../src/lib/snipstack/presets";
import { renderTemplate } from "../src/lib/snipstack/template";
import type { Snippet, VaultDocument } from "../src/lib/snipstack/types";

const USAGE = `SnipStack CLI — by ByteSerix

Usage:
  snipstack list [--file <vault.json>] [--kind <code|cli|prompt|sql>] [--tag <tag>]
  snipstack render <slug> [--file <vault.json>] [--var key=val ...]
  snipstack export-md <slug> [--file <vault.json>] [--out <path>]

Options:
  --help, -h      Show this help message
`;

function getFlag(args: string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

function getAllVars(args: string[]): Record<string, string> {
  const vars: Record<string, string> = {};
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--var" && args[i + 1]) {
      const pair = args[i + 1];
      const eq = pair.indexOf("=");
      if (eq !== -1) {
        vars[pair.slice(0, eq).trim()] = pair.slice(eq + 1);
      }
      i += 1;
    }
  }
  return vars;
}

function loadVault(filePath?: string): VaultDocument {
  if (!filePath) return createStarterVault();
  const abs = path.resolve(process.cwd(), filePath);
  const raw = fs.readFileSync(abs, "utf8");
  const parsed = JSON.parse(raw) as VaultDocument;
  if (parsed.schemaVersion !== "snipstack/v1") {
    throw new Error(`Unsupported schemaVersion in ${filePath}`);
  }
  return parsed;
}

function findSnippet(vault: VaultDocument, slug: string): Snippet {
  const found = vault.snippets.find((s) => s.slug === slug);
  if (!found) {
    console.error(`Error: snippet "${slug}" not found in vault "${vault.name}".`);
    process.exit(1);
  }
  return found;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(USAGE.trimEnd());
    process.exit(0);
  }

  const command = args[0];
  const file = getFlag(args, "--file");
  const vault = loadVault(file);

  if (command === "list") {
    const kind = getFlag(args, "--kind")?.toLowerCase();
    const tag = getFlag(args, "--tag")?.toLowerCase();

    const filtered = vault.snippets.filter((s) => {
      if (kind && s.kind !== kind) return false;
      if (tag && !s.tags.some((t) => t.toLowerCase() === tag)) return false;
      return true;
    });

    if (filtered.length === 0) {
      console.log("No snippets matched filters.");
      process.exit(0);
    }

    for (const s of filtered) {
      const pin = s.pinned ? "*" : " ";
      console.log(`${pin} [${s.kind.padEnd(6)}] ${s.slug.padEnd(22)} ${s.title}`);
    }
    process.exit(0);
  }

  if (command === "render") {
    const slug = args[1];
    if (!slug) {
      console.error("Error: missing <slug> argument.\n" + USAGE);
      process.exit(1);
    }
    const snippet = findSnippet(vault, slug);
    const vars = getAllVars(args);
    const res = renderTemplate(snippet.body, vars);
    process.stdout.write(res.output + "\n");
    if (res.unresolved.length > 0) {
      console.error(
        `Warning: unresolved variable(s): ${res.unresolved.join(", ")}`
      );
    }
    process.exit(0);
  }

  if (command === "export-md") {
    const slug = args[1];
    const out = getFlag(args, "--out");
    if (!slug) {
      console.error("Error: missing <slug> argument.\n" + USAGE);
      process.exit(1);
    }
    const snippet = findSnippet(vault, slug);
    const md = exportSnippetToObsidianMd(snippet);
    if (out) {
      fs.writeFileSync(path.resolve(process.cwd(), out), md, "utf8");
      console.log(`Wrote Markdown note to ${out}`);
    } else {
      process.stdout.write(md);
    }
    process.exit(0);
  }

  console.error(`Error: unknown command "${command}".\n` + USAGE);
  process.exit(1);
}

main();
