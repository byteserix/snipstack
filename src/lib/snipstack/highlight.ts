export type HighlightTokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "fn"
  | "operator"
  | "var"
  | "heading";

export interface HighlightToken {
  kind: HighlightTokenKind;
  value: string;
}

type LangFamily = "js" | "sql" | "shell" | "go" | "py" | "rust" | "yaml" | "md" | "plain";

const KEYWORDS: Record<Exclude<LangFamily, "plain" | "md">, Set<string>> = {
  js: new Set([
    "import", "export", "from", "default", "const", "let", "var", "function",
    "return", "if", "else", "for", "while", "switch", "case", "break", "continue",
    "async", "await", "try", "catch", "finally", "throw", "new", "class", "extends",
    "implements", "interface", "type", "enum", "as", "typeof", "keyof", "in", "of",
    "true", "false", "null", "undefined", "void", "readonly", "public", "private",
  ]),
  sql: new Set([
    "select", "from", "where", "join", "inner", "left", "right", "full", "outer",
    "on", "as", "and", "or", "not", "in", "is", "null", "insert", "into", "values",
    "update", "set", "delete", "create", "table", "index", "alter", "drop", "view",
    "group", "by", "order", "having", "limit", "offset", "distinct", "union", "all",
    "case", "when", "then", "else", "end", "with", "asc", "desc", "primary", "key",
    "foreign", "references", "constraint", "default", "exists", "between", "like",
    "ilike", "returning", "begin", "commit", "rollback", "explain", "analyze", "true",
    "false", "pg_size_pretty", "pg_total_relation_size", "count", "sum", "avg", "min",
    "max", "coalesce", "now", "cast",
  ]),
  shell: new Set([
    "if", "then", "else", "elif", "fi", "for", "do", "done", "while", "case", "esac",
    "function", "export", "local", "return", "exit", "echo", "printf", "cd", "ls",
    "cp", "mv", "rm", "mkdir", "grep", "awk", "sed", "find", "xargs", "cat", "curl",
    "jq", "git", "docker", "kubectl", "pnpm", "npm", "npx", "node", "go", "python",
    "kill", "lsof", "ss", "ps", "tar", "ssh", "scp", "openssl", "sudo", "chmod",
    "chown", "systemctl", "journalctl", "from", "run", "cmd", "copy", "env", "workdir",
    "expose", "entrypoint", "label", "arg", "volume", "user", "true", "false",
  ]),
  go: new Set([
    "package", "import", "func", "var", "const", "type", "struct", "interface", "map",
    "chan", "go", "defer", "return", "if", "else", "for", "range", "switch", "case",
    "default", "select", "break", "continue", "fallthrough", "true", "false", "nil",
    "error", "string", "int", "int64", "bool", "byte", "any", "make", "len", "append",
  ]),
  py: new Set([
    "import", "from", "as", "def", "class", "return", "if", "elif", "else", "for",
    "while", "break", "continue", "pass", "try", "except", "finally", "raise", "with",
    "lambda", "yield", "async", "await", "and", "or", "not", "in", "is", "None",
    "True", "False", "self", "print",
  ]),
  rust: new Set([
    "fn", "let", "mut", "const", "pub", "struct", "enum", "impl", "trait", "match",
    "if", "else", "loop", "while", "for", "in", "return", "use", "mod", "crate",
    "async", "await", "move", "ref", "where", "type", "true", "false", "Some", "None",
    "Ok", "Err", "Self",
  ]),
  yaml: new Set(["true", "false", "null", "yes", "no", "on", "off"]),
};

function detectFamily(language: string): LangFamily {
  const l = language.trim().toLowerCase();
  if (["ts", "tsx", "typescript", "js", "jsx", "javascript", "json", "jsonc"].includes(l)) return "js";
  if (["sql", "postgres", "postgresql", "psql", "mysql", "sqlite", "tsql"].includes(l)) return "sql";
  if (["bash", "sh", "zsh", "shell", "cli", "powershell", "ps1", "dockerfile", "docker"].includes(l)) return "shell";
  if (["go", "golang"].includes(l)) return "go";
  if (["py", "python"].includes(l)) return "py";
  if (["rs", "rust"].includes(l)) return "rust";
  if (["yaml", "yml", "toml"].includes(l)) return "yaml";
  if (["md", "markdown", "prompt", "text", "txt"].includes(l)) return "md";
  return "plain";
}

function tokenizeLine(line: string, family: LangFamily): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  if (line.length === 0) return tokens;

  // Markdown heading shortcut
  if (family === "md" && /^\s{0,3}#{1,6}\s+/.test(line)) {
    const parts = line.split(/(\{\{[^{}]+\}\})/g);
    for (const p of parts) {
      if (!p) continue;
      if (p.startsWith("{{") && p.endsWith("}}")) {
        tokens.push({ kind: "var", value: p });
      } else {
        tokens.push({ kind: "heading", value: p });
      }
    }
    return tokens;
  }

  let i = 0;
  const n = line.length;

  const push = (kind: HighlightTokenKind, value: string) => {
    if (!value) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) {
      prev.value += value;
    } else {
      tokens.push({ kind, value });
    }
  };

  while (i < n) {
    // SnipStack template token {{...}} always highlighted across all languages
    if (line[i] === "{" && line[i + 1] === "{") {
      const close = line.indexOf("}}", i + 2);
      if (close !== -1) {
        push("var", line.slice(i, close + 2));
        i = close + 2;
        continue;
      }
    }

    // Comments
    if (
      (family === "js" || family === "go" || family === "rust") &&
      line[i] === "/" &&
      line[i + 1] === "/"
    ) {
      push("comment", line.slice(i));
      break;
    }
    if (family === "sql" && line[i] === "-" && line[i + 1] === "-") {
      push("comment", line.slice(i));
      break;
    }
    if (
      (family === "shell" || family === "py" || family === "yaml") &&
      line[i] === "#" &&
      (i === 0 || /\s/.test(line[i - 1]))
    ) {
      push("comment", line.slice(i));
      break;
    }

    // Strings: single, double, backtick
    const ch = line[i];
    if (ch === '"' || ch === "'" || ch === "`") {
      let j = i + 1;
      while (j < n) {
        // Keep template var tokens readable inside strings
        if (line[j] === "{" && line[j + 1] === "{") {
          const close = line.indexOf("}}", j + 2);
          if (close !== -1) {
            push("string", line.slice(i, j));
            push("var", line.slice(j, close + 2));
            i = close + 2;
            j = i;
            continue;
          }
        }
        if (line[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (line[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      push("string", line.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9._xXa-fA-F]/.test(line[j])) j += 1;
      push("number", line.slice(i, j));
      i = j;
      continue;
    }

    // Shell flags (--flag / -f)
    if (family === "shell" && ch === "-" && (i === 0 || /\s/.test(line[i - 1]))) {
      let j = i + 1;
      if (line[j] === "-") j += 1;
      if (j < n && /[A-Za-z]/.test(line[j])) {
        while (j < n && /[A-Za-z0-9_-]/.test(line[j])) j += 1;
        push("operator", line.slice(i, j));
        i = j;
        continue;
      }
    }

    // Shell env vars $FOO / ${FOO}
    if (family === "shell" && ch === "$" && i + 1 < n && /[A-Za-z_{]/.test(line[i + 1])) {
      let j = i + 1;
      if (line[j] === "{") {
        const close = line.indexOf("}", j + 1);
        j = close !== -1 ? close + 1 : n;
      } else {
        while (j < n && /[A-Za-z0-9_]/.test(line[j])) j += 1;
      }
      push("fn", line.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers / keywords / function calls
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_-]/.test(line[j])) {
        if (line[j] === "-" && family !== "shell" && family !== "yaml") break;
        j += 1;
      }
      const word = line.slice(i, j);
      const kwSet = family !== "plain" && family !== "md" ? KEYWORDS[family] : null;
      const lower = family === "sql" || family === "shell" || family === "yaml" ? word.toLowerCase() : word;

      // YAML key: value
      if (family === "yaml" && line[j] === ":") {
        push("keyword", word);
      } else if (kwSet && kwSet.has(lower)) {
        push("keyword", word);
      } else if (line[j] === "(" && family !== "md") {
        push("fn", word);
      } else {
        push("plain", word);
      }
      i = j;
      continue;
    }

    // Operators / pipes / redirects
    if (/[=<>!&|+\-*/%?:;,]/.test(ch)) {
      push("operator", ch);
      i += 1;
      continue;
    }

    push("plain", ch);
    i += 1;
  }

  return tokens;
}

/**
 * Pure zero-dependency line-by-line syntax highlighter with native SnipStack {{token}} awareness.
 */
export function highlightCode(code: string, language: string): HighlightToken[][] {
  const family = detectFamily(language);
  return code.split(/\r?\n/).map((line) => tokenizeLine(line, family));
}
