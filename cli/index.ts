import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mergeVaultsByRevision, planVaultFileTree } from "../src/lib/snipstack/gitSync";
import {
  exportObsidianMoc,
  exportSnippetToObsidianMd,
  parseMarkdownSnippet,
} from "../src/lib/snipstack/markdown";
import { createStarterVault } from "../src/lib/snipstack/presets";
import { searchSnippetsWithMeta } from "../src/lib/snipstack/search";
import { createSharePack, encodeSharePackToHash } from "../src/lib/snipstack/share";
import {
  extractVariables,
  renderTemplate,
  validateTemplate,
} from "../src/lib/snipstack/template";
import { exportVaultToZip } from "../src/lib/snipstack/zip";
import type { Snippet, VaultDocument } from "../src/lib/snipstack/types";

const USAGE = `SnipStack CLI v2.0 — by ByteSerix

Usage:
  snipstack list [--file <vault.json>] [--kind <code|cli|prompt|sql>] [--tag <tag>] [--folder <folder>]
  snipstack search <query> [--file <vault.json>] [--no-fuzzy]
  snipstack render <slug> [--file <vault.json>] [--var key=val ...]
  snipstack validate [<slug>] [--file <vault.json>]
  snipstack export-md <slug> [--file <vault.json>] [--out <path>]
  snipstack export-zip --out <path.zip> [--file <vault.json>] [--git]
  snipstack share <slug...> [--file <vault.json>] [--out <pack.snippack.json>] [--url]
  snipstack obsidian-sync <obsidianDir> [--file <vault.json>] [--pull]
  snipstack git-sync <init|status|pull|push> <repoDir> [--file <vault.json>] [--message <msg>]
  snipstack completion <bash|zsh|fish|powershell>
  snipstack __complete [words...]

Options:
  --help, -h      Show this help message
`;

const COMMANDS = [
  "list",
  "search",
  "render",
  "validate",
  "export-md",
  "export-zip",
  "share",
  "obsidian-sync",
  "git-sync",
  "completion",
];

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
  if (
    parsed.schemaVersion !== "snipstack/v1" &&
    parsed.schemaVersion !== "snipstack/v2"
  ) {
    throw new Error(`Unsupported schemaVersion in ${filePath}`);
  }
  return parsed;
}

function writeFileRecursive(filePath: string, content: string | Uint8Array) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function findSnippet(vault: VaultDocument, slug: string): Snippet {
  const found = vault.snippets.find((s) => s.slug === slug);
  if (!found) {
    console.error(`Error: snippet "${slug}" not found in vault "${vault.name}".`);
    process.exit(1);
  }
  return found;
}

function walkMdFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".git") continue;
      results.push(...walkMdFiles(full));
    } else if (
      entry.name.endsWith(".md") &&
      entry.name !== "00-SnipStack-Index.md" &&
      entry.name !== "README.md"
    ) {
      results.push(full);
    }
  }
  return results;
}

function runGit(repoDir: string, gitArgs: string[]): string {
  return execFileSync("git", ["-C", repoDir, ...gitArgs], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function buildCompletionScript(shell: string): string {
  if (shell === "bash") {
    return `_snipstack_completions() {
  local IFS=$'\\n'
  local candidates
  candidates=$(snipstack __complete "\${COMP_WORDS[@]:1}" 2>/dev/null || pnpm --silent snipstack __complete "\${COMP_WORDS[@]:1}" 2>/dev/null)
  COMPREPLY=( $(compgen -W "$candidates" -- "\${COMP_WORDS[COMP_CWORD]}") )
}
complete -F _snipstack_completions snipstack
`;
  }
  if (shell === "zsh") {
    return `#compdef snipstack
_snipstack() {
  local -a candidates
  candidates=("\${(@f)$(snipstack __complete "\${words[@]:2}" 2>/dev/null || pnpm --silent snipstack __complete "\${words[@]:2}" 2>/dev/null)}")
  _describe 'values' candidates
}
compdef _snipstack snipstack
`;
  }
  if (shell === "fish") {
    return `complete -c snipstack -f -a '(snipstack __complete (commandline -opc)[2..-1] 2>/dev/null; or pnpm --silent snipstack __complete (commandline -opc)[2..-1] 2>/dev/null)'
`;
  }
  if (shell === "powershell") {
    return `Register-ArgumentCompleter -Native -CommandName snipstack -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)
  $tokens = $commandAst.CommandElements | Select-Object -Skip 1 | ForEach-Object { $_.ToString() }
  $items = pnpm --silent snipstack __complete @tokens 2>$null
  $items | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
    [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
  }
}
`;
  }
  throw new Error(`Unsupported shell "${shell}". Expected bash, zsh, fish, or powershell.`);
}

function handleDynamicComplete(words: string[]) {
  const vault = loadVault(getFlag(words, "--file"));
  if (words.length === 0 || (words.length === 1 && !COMMANDS.includes(words[0]))) {
    console.log(COMMANDS.join("\n"));
    return;
  }
  const cmd = words[0];
  const last = words[words.length - 1];

  if (last === "--var" && cmd === "render") {
    const slug = words[1];
    const sn = vault.snippets.find((s) => s.slug === slug);
    if (sn) {
      const vars = extractVariables(sn.body);
      console.log(vars.map((v) => `${v.name}=`).join("\n"));
    }
    return;
  }

  if (last === "--kind") {
    console.log("code\ncli\nprompt\nsql");
    return;
  }

  if (cmd === "render" || cmd === "validate" || cmd === "export-md" || cmd === "share") {
    const slugs = vault.snippets.map((s) => s.slug);
    const flags = ["--file", "--out", "--var", "--url"];
    console.log([...slugs, ...flags].join("\n"));
    return;
  }

  if (cmd === "git-sync") {
    console.log("init\nstatus\npull\npush");
    return;
  }

  if (cmd === "completion") {
    console.log("bash\nzsh\nfish\npowershell");
    return;
  }

  console.log("--file\n--kind\n--tag\n--folder\n--out\n--help");
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes("--help") || args.includes("-h")) {
    console.log(USAGE.trimEnd());
    process.exit(0);
  }

  const command = args[0];

  if (command === "__complete") {
    handleDynamicComplete(args.slice(1));
    process.exit(0);
  }

  if (command === "completion") {
    const shell = (args[1] ?? "bash").toLowerCase();
    console.log(buildCompletionScript(shell).trimEnd());
    process.exit(0);
  }

  const file = getFlag(args, "--file");
  const vault = loadVault(file);

  if (command === "list") {
    const kind = getFlag(args, "--kind")?.toLowerCase();
    const tag = getFlag(args, "--tag")?.toLowerCase();
    const folder = getFlag(args, "--folder")?.toLowerCase();

    const filtered = vault.snippets.filter((s) => {
      if (kind && s.kind !== kind) return false;
      if (tag && !s.tags.some((t) => t.toLowerCase() === tag)) return false;
      if (folder && s.folder.toLowerCase() !== folder && !s.folder.toLowerCase().startsWith(`${folder}/`)) {
        return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      console.log("No snippets matched filters.");
      process.exit(0);
    }

    for (const s of filtered) {
      const pin = s.pinned ? "*" : " ";
      const ver = `v${s.version ?? 1}`.padEnd(3);
      console.log(`${pin} [${s.kind.padEnd(6)}] ${ver} ${s.slug.padEnd(22)} ${s.title}`);
    }
    process.exit(0);
  }

  if (command === "search") {
    const queryParts = args.slice(1).filter((a, i, arr) => {
      if (a === "--no-fuzzy" || a === "--file") return false;
      if (i > 0 && arr[i - 1] === "--file") return false;
      return true;
    });
    const query = queryParts.join(" ").trim();
    if (!query) {
      console.error("Error: missing search query.\n" + USAGE);
      process.exit(1);
    }
    const fuzzy = !args.includes("--no-fuzzy");
    const matches = searchSnippetsWithMeta(vault.snippets, query, "pinned", { fuzzy });
    if (matches.length === 0) {
      console.log("No matching snippets found.");
      process.exit(0);
    }
    for (const m of matches) {
      const s = m.snippet;
      console.log(
        `[${m.matchType.padEnd(6)}] ${s.slug.padEnd(22)} ${s.title}${m.excerpt ? `  — ${m.excerpt}` : ""}`
      );
    }
    process.exit(0);
  }

  if (command === "validate") {
    const slug = args[1] && !args[1].startsWith("--") ? args[1] : undefined;
    const targets = slug ? [findSnippet(vault, slug)] : vault.snippets;
    let errorCount = 0;

    for (const s of targets) {
      const res = validateTemplate(s.body);
      if (!res.valid) {
        errorCount += res.issues.length;
        console.error(`FAIL ${s.slug}:`);
        for (const issue of res.issues) {
          console.error(`  - [${issue.severity}]${issue.line ? ` L${issue.line}` : ""} ${issue.message}`);
        }
      }
    }

    if (errorCount > 0) {
      console.error(`Validation failed with ${errorCount} issue(s).`);
      process.exit(1);
    }
    console.log(`OK: validated ${targets.length} snippet(s) with 0 syntax errors.`);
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
    const validation = validateTemplate(snippet.body, vars);
    const res = renderTemplate(snippet.body, vars);
    process.stdout.write(res.output + "\n");
    if (res.unresolved.length > 0) {
      console.error(`Warning: unresolved variable(s): ${res.unresolved.join(", ")}`);
    }
    for (const issue of validation.issues) {
      console.error(`Validation [${issue.severity}]: ${issue.message}`);
    }
    if (!validation.valid) {
      process.exit(1);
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
    const md = exportSnippetToObsidianMd(snippet, { includeFrontmatterV2: true });
    if (out) {
      writeFileRecursive(path.resolve(process.cwd(), out), md);
      console.log(`Wrote Markdown note to ${out}`);
    } else {
      process.stdout.write(md);
    }
    process.exit(0);
  }

  if (command === "export-zip") {
    const out = getFlag(args, "--out");
    if (!out) {
      console.error("Error: missing --out <path.zip> flag.");
      process.exit(1);
    }
    const includeGitFiles = args.includes("--git");
    const zipBytes = exportVaultToZip(vault, { obsidian: vault.obsidian, includeGitFiles });
    const abs = path.resolve(process.cwd(), out);
    writeFileRecursive(abs, zipBytes);
    console.log(`Wrote ZIP archive (${zipBytes.length} bytes, ${vault.snippets.length} snippets) to ${out}`);
    process.exit(0);
  }

  if (command === "share") {
    const slugs = args.slice(1).filter((a, i, arr) => {
      if (a.startsWith("--")) return false;
      if (i > 0 && (arr[i - 1] === "--file" || arr[i - 1] === "--out")) return false;
      return true;
    });
    const picked = slugs.length > 0 ? slugs.map((s) => findSnippet(vault, s)) : vault.snippets;
    const pack = createSharePack(picked, `${vault.name} (${picked.length})`);
    if (args.includes("--url")) {
      console.log(encodeSharePackToHash(pack));
      process.exit(0);
    }
    const json = JSON.stringify(pack, null, 2) + "\n";
    const out = getFlag(args, "--out");
    if (out) {
      writeFileRecursive(path.resolve(process.cwd(), out), json);
      console.log(`Wrote share pack (${picked.length} snippets) to ${out}`);
    } else {
      process.stdout.write(json);
    }
    process.exit(0);
  }

  if (command === "obsidian-sync") {
    const targetDir = args[1];
    if (!targetDir) {
      console.error("Error: missing <obsidianDir> argument.");
      process.exit(1);
    }
    const absDir = path.resolve(process.cwd(), targetDir);
    if (args.includes("--pull")) {
      if (!file) {
        console.error("Error: --pull requires --file <vault.json>.");
        process.exit(1);
      }
      const files = walkMdFiles(absDir);
      const parsed: Snippet[] = [];
      for (const f of files) {
        const sn = parseMarkdownSnippet(fs.readFileSync(f, "utf8"));
        if (sn) parsed.push(sn);
      }
      const { merged, added, updated } = mergeVaultsByRevision(vault, {
        ...vault,
        snippets: parsed,
      });
      writeFileRecursive(path.resolve(process.cwd(), file), JSON.stringify(merged, null, 2) + "\n");
      console.log(`Pulled ${files.length} Markdown notes: +${added} added, ${updated} updated.`);
      process.exit(0);
    }

    fs.mkdirSync(absDir, { recursive: true });
    const moc = exportObsidianMoc(vault, path.basename(absDir));
    writeFileRecursive(path.join(absDir, "00-SnipStack-Index.md"), moc);
    for (const s of vault.snippets) {
      const folder = (s.folder || "general").replace(/^\/+|\/+$/g, "");
      const related = vault.snippets
        .filter((o) => o.id !== s.id && (o.folder === s.folder || o.tags.some((t) => s.tags.includes(t))))
        .slice(0, 5);
      const md = exportSnippetToObsidianMd(s, {
        relatedSnippets: related,
        includeFrontmatterV2: true,
        rootFolder: path.basename(absDir),
      });
      writeFileRecursive(path.join(absDir, folder, `${s.slug}.md`), md);
    }
    console.log(`Synced ${vault.snippets.length} snippet(s) + 00-SnipStack-Index.md to ${targetDir}`);
    process.exit(0);
  }

  if (command === "git-sync") {
    const sub = args[1];
    const repoDir = args[2];
    if (!sub || !repoDir) {
      console.error("Error: usage is `snipstack git-sync <init|status|pull|push> <repoDir>`");
      process.exit(1);
    }
    const absRepo = path.resolve(process.cwd(), repoDir);

    if (sub === "init") {
      fs.mkdirSync(absRepo, { recursive: true });
      if (!fs.existsSync(path.join(absRepo, ".git"))) {
        runGit(absRepo, ["init"]);
      }
      const tree = planVaultFileTree(vault, vault.obsidian);
      for (const item of tree) {
        writeFileRecursive(path.join(absRepo, item.path), item.content);
      }
      console.log(`Initialized Git-synced vault in ${repoDir} (${tree.length} files).`);
      process.exit(0);
    }

    if (sub === "status") {
      console.log(runGit(absRepo, ["status", "-sb"]) || "Clean working tree.");
      process.exit(0);
    }

    if (sub === "push") {
      const tree = planVaultFileTree(vault, vault.obsidian);
      for (const item of tree) {
        writeFileRecursive(path.join(absRepo, item.path), item.content);
      }
      runGit(absRepo, ["add", "-A"]);
      const status = runGit(absRepo, ["status", "--porcelain"]);
      if (!status) {
        console.log("No changes to commit.");
        process.exit(0);
      }
      const msg = getFlag(args, "--message") || `sync vault (${vault.snippets.length} snippets)`;
      runGit(absRepo, ["commit", "-m", msg]);
      console.log(`Committed vault sync in ${repoDir}: "${msg}"`);
      process.exit(0);
    }

    if (sub === "pull") {
      const repoJson = path.join(absRepo, "vault.snipstack.json");
      if (!fs.existsSync(repoJson)) {
        console.error(`Error: ${repoJson} not found.`);
        process.exit(1);
      }
      const remoteVault = JSON.parse(fs.readFileSync(repoJson, "utf8")) as VaultDocument;
      const { merged, added, updated, conflicts } = mergeVaultsByRevision(vault, remoteVault);
      if (file) {
        writeFileRecursive(path.resolve(process.cwd(), file), JSON.stringify(merged, null, 2) + "\n");
      }
      console.log(
        `Merged remote vault: +${added} added, ${updated} updated, ${conflicts.length} conflict(s) resolved.`
      );
      process.exit(0);
    }

    console.error(`Error: unknown git-sync subcommand "${sub}".`);
    process.exit(1);
  }

  console.error(`Error: unknown command "${command}".\n` + USAGE);
  process.exit(1);
}

main();
