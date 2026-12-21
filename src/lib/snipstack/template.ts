import type { RenderResult, SnippetVariable, TemplateToken } from "./types";

const TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;

function parsePlaceholderExpr(expr: string): {
  name: string;
  defaultValue?: string;
  choices?: string[];
} | null {
  const trimmed = expr.trim();
  if (!trimmed) return null;

  // Choice syntax: {{var|opt1|opt2|opt3}}
  const pipeIdx = trimmed.indexOf("|");
  const eqIdx = trimmed.indexOf("=");

  if (pipeIdx !== -1 && (eqIdx === -1 || pipeIdx < eqIdx)) {
    const parts = trimmed.split("|").map((p) => p.trim());
    const name = parts[0];
    const choices = parts.slice(1).filter((c) => c.length > 0);
    if (!name || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) return null;
    if (choices.length === 0) return { name };
    return {
      name,
      choices,
      defaultValue: choices[0],
    };
  }

  // Default syntax: {{var=default}}
  if (eqIdx !== -1) {
    const name = trimmed.slice(0, eqIdx).trim();
    const defaultValue = trimmed.slice(eqIdx + 1).trim();
    if (!name || !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) return null;
    return {
      name,
      defaultValue,
    };
  }

  // Plain syntax: {{var}}
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(trimmed)) return null;
  return { name: trimmed };
}

export function tokenizeTemplate(body: string): TemplateToken[] {
  const tokens: TemplateToken[] = [];
  let lastIndex = 0;
  TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(body)) !== null) {
    const start = match.index;
    const raw = match[0];
    const parsed = parsePlaceholderExpr(match[1]);

    if (!parsed) {
      continue;
    }

    if (start > lastIndex) {
      tokens.push({ type: "text", value: body.slice(lastIndex, start) });
    }
    tokens.push({
      type: "var",
      raw,
      name: parsed.name,
      defaultValue: parsed.defaultValue,
      choices: parsed.choices,
    });
    lastIndex = start + raw.length;
  }

  if (lastIndex < body.length) {
    tokens.push({ type: "text", value: body.slice(lastIndex) });
  }

  return tokens;
}

export function extractVariables(body: string): SnippetVariable[] {
  const map = new Map<string, SnippetVariable>();
  const tokens = tokenizeTemplate(body);

  for (const token of tokens) {
    if (token.type !== "var") continue;
    const existing = map.get(token.name);
    if (!existing) {
      map.set(token.name, {
        name: token.name,
        defaultValue: token.defaultValue,
        choices: token.choices,
      });
    } else {
      if (!existing.choices && token.choices) {
        existing.choices = token.choices;
      }
      if (existing.defaultValue === undefined && token.defaultValue !== undefined) {
        existing.defaultValue = token.defaultValue;
      }
    }
  }

  return Array.from(map.values());
}

export function buildDefaultValues(body: string): Record<string, string> {
  const vars = extractVariables(body);
  const out: Record<string, string> = {};
  for (const v of vars) {
    out[v.name] = v.defaultValue ?? "";
  }
  return out;
}

export function renderTemplate(
  body: string,
  values: Record<string, string | undefined>
): RenderResult {
  const vars = extractVariables(body);
  const varMeta = new Map(vars.map((v) => [v.name, v]));
  const unresolvedSet = new Set<string>();
  const usedDefaultsSet = new Set<string>();

  const tokens = tokenizeTemplate(body);
  let output = "";

  for (const token of tokens) {
    if (token.type === "text") {
      output += token.value;
      continue;
    }

    const provided = values[token.name];
    if (provided !== undefined && provided.length > 0) {
      output += provided;
      continue;
    }

    const meta = varMeta.get(token.name);
    const fallback = token.defaultValue ?? meta?.defaultValue;
    if (fallback !== undefined && fallback.length > 0) {
      usedDefaultsSet.add(token.name);
      output += fallback;
      continue;
    }

    unresolvedSet.add(token.name);
    output += token.raw;
  }

  return {
    output,
    unresolved: Array.from(unresolvedSet),
    usedDefaults: Array.from(usedDefaultsSet),
  };
}
