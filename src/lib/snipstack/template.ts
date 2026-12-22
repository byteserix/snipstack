import type {
  RenderResult,
  SnippetVariable,
  SnippetVariableType,
  TemplateToken,
  TemplateTransform,
  TemplateValidationIssue,
  TemplateValidationResult,
} from "./types";

const TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_-]*$/;

const VALID_TRANSFORMS = new Set<TemplateTransform>([
  "upper",
  "lower",
  "kebab",
  "snake",
  "camel",
  "pascal",
  "trim",
  "quote",
]);

const BUILTINS = new Set(["$date", "$iso", "$uuid"]);

export interface RenderContext {
  now?: Date;
  uuid?: string;
}

function splitWords(val: string): string[] {
  return val
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
}

export function applyTransform(value: string, transform: TemplateTransform): string {
  switch (transform) {
    case "upper":
      return value.toUpperCase();
    case "lower":
      return value.toLowerCase();
    case "trim":
      return value.trim();
    case "kebab":
      return splitWords(value).map((w) => w.toLowerCase()).join("-");
    case "snake":
      return splitWords(value).map((w) => w.toLowerCase()).join("_");
    case "camel": {
      const words = splitWords(value).map((w) => w.toLowerCase());
      if (words.length === 0) return "";
      return words[0] + words.slice(1).map((w) => w[0].toUpperCase() + w.slice(1)).join("");
    }
    case "pascal":
      return splitWords(value)
        .map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
        .join("");
    case "quote":
      return JSON.stringify(value);
  }
}

export function applyTransforms(value: string, transforms?: TemplateTransform[]): string {
  if (!transforms || transforms.length === 0) return value;
  let out = value;
  for (const t of transforms) {
    out = applyTransform(out, t);
  }
  return out;
}

function parseTypeSpec(specRaw: string): {
  varType?: SnippetVariableType;
  pattern?: string;
  required?: boolean;
} | null {
  const spec = specRaw.trim();
  const lower = spec.toLowerCase();
  if (lower === "number" || lower === "email" || lower === "url" || lower === "text") {
    return { varType: lower };
  }
  if (lower === "required") {
    return { varType: "required", required: true };
  }
  const regexMatch = spec.match(/^regex\((.+)\)$/i);
  if (regexMatch) {
    return { varType: "regex", pattern: regexMatch[1] };
  }
  return null;
}

function parsePlaceholderExpr(expr: string): {
  name: string;
  defaultValue?: string;
  choices?: string[];
  varType?: SnippetVariableType;
  pattern?: string;
  required?: boolean;
  transforms?: TemplateTransform[];
} | null {
  let working = expr.trim();
  if (!working) return null;

  // Strip transform pipeline: {{name -> trim -> kebab}}
  let transforms: TemplateTransform[] | undefined;
  const arrowParts = working.split(/\s*->\s*/);
  if (arrowParts.length > 1) {
    working = arrowParts[0].trim();
    const parsedTransforms: TemplateTransform[] = [];
    for (let i = 1; i < arrowParts.length; i += 1) {
      const t = arrowParts[i].trim().toLowerCase() as TemplateTransform;
      if (!VALID_TRANSFORMS.has(t)) return null;
      parsedTransforms.push(t);
    }
    if (parsedTransforms.length > 0) transforms = parsedTransforms;
  }

  // Choice syntax: {{var|opt1|opt2|opt3}}
  const pipeIdx = working.indexOf("|");
  const eqIdx = working.indexOf("=");

  if (pipeIdx !== -1 && (eqIdx === -1 || pipeIdx < eqIdx)) {
    const parts = working.split("|").map((p) => p.trim());
    const namePart = parts[0];
    const choices = parts.slice(1).filter((c) => c.length > 0);
    if (!namePart || !IDENT_RE.test(namePart)) return null;
    if (choices.length === 0) {
      return transforms ? { name: namePart, transforms } : { name: namePart };
    }
    return {
      name: namePart,
      choices,
      defaultValue: choices[0],
      ...(transforms ? { transforms } : {}),
    };
  }

  // Default syntax: {{var=default}} or {{var:type=default}}
  let left = working;
  let defaultValue: string | undefined;
  if (eqIdx !== -1) {
    left = working.slice(0, eqIdx).trim();
    defaultValue = working.slice(eqIdx + 1).trim();
  }

  // Optional type annotation: var:number / var:email / var:url / var:required / var:regex(...)
  let name = left;
  let varType: SnippetVariableType | undefined;
  let pattern: string | undefined;
  let required: boolean | undefined;
  const colonIdx = left.indexOf(":");
  if (colonIdx !== -1) {
    name = left.slice(0, colonIdx).trim();
    const typeInfo = parseTypeSpec(left.slice(colonIdx + 1));
    if (!typeInfo) return null;
    varType = typeInfo.varType;
    pattern = typeInfo.pattern;
    required = typeInfo.required;
  }

  if (!name || !IDENT_RE.test(name)) return null;

  return {
    name,
    ...(defaultValue !== undefined ? { defaultValue } : {}),
    ...(varType ? { varType } : {}),
    ...(pattern ? { pattern } : {}),
    ...(required ? { required } : {}),
    ...(transforms ? { transforms } : {}),
  };
}

function parseControlExpr(
  expr: string
): { directive: "if" | "unless" | "else" | "endif" | "endunless"; condition?: string } | null {
  const trimmed = expr.trim();
  if (trimmed === "#else" || trimmed === "else") return { directive: "else" };
  if (trimmed === "/if") return { directive: "endif" };
  if (trimmed === "/unless") return { directive: "endunless" };

  const ifMatch = trimmed.match(/^#if\s+([A-Za-z_][A-Za-z0-9_-]*)$/);
  if (ifMatch) return { directive: "if", condition: ifMatch[1] };

  const unlessMatch = trimmed.match(/^#unless\s+([A-Za-z_][A-Za-z0-9_-]*)$/);
  if (unlessMatch) return { directive: "unless", condition: unlessMatch[1] };

  return null;
}

export function tokenizeTemplate(body: string): TemplateToken[] {
  const tokens: TemplateToken[] = [];
  let lastIndex = 0;
  TOKEN_RE.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = TOKEN_RE.exec(body)) !== null) {
    const start = match.index;
    const raw = match[0];
    const inner = match[1].trim();

    if (BUILTINS.has(inner)) {
      if (start > lastIndex) {
        tokens.push({ type: "text", value: body.slice(lastIndex, start) });
      }
      tokens.push({
        type: "builtin",
        raw,
        name: inner.slice(1) as "date" | "iso" | "uuid",
      });
      lastIndex = start + raw.length;
      continue;
    }

    const ctrl = parseControlExpr(inner);
    if (ctrl) {
      if (start > lastIndex) {
        tokens.push({ type: "text", value: body.slice(lastIndex, start) });
      }
      tokens.push({
        type: "control",
        raw,
        directive: ctrl.directive,
        condition: ctrl.condition,
      });
      lastIndex = start + raw.length;
      continue;
    }

    const parsed = parsePlaceholderExpr(inner);
    if (!parsed) {
      continue;
    }

    if (start > lastIndex) {
      tokens.push({ type: "text", value: body.slice(lastIndex, start) });
    }
    const token: TemplateToken = {
      type: "var",
      raw,
      name: parsed.name,
      defaultValue: parsed.defaultValue,
      choices: parsed.choices,
    };
    if (parsed.varType) token.varType = parsed.varType;
    if (parsed.pattern) token.pattern = parsed.pattern;
    if (parsed.required) token.required = parsed.required;
    if (parsed.transforms) token.transforms = parsed.transforms;
    tokens.push(token);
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
    if (token.type === "control" && token.condition) {
      if (!map.has(token.condition)) {
        map.set(token.condition, {
          name: token.condition,
          defaultValue: "",
          varType: "flag",
        });
      }
      continue;
    }
    if (token.type !== "var") continue;

    const existing = map.get(token.name);
    if (!existing) {
      // Preserve exact v1 key shape when no v2 metadata is present
      const entry: SnippetVariable = {
        name: token.name,
        defaultValue: token.defaultValue,
        choices: token.choices,
      };
      if (token.varType) entry.varType = token.varType;
      if (token.pattern) entry.pattern = token.pattern;
      if (token.required) entry.required = token.required;
      if (token.transforms) entry.transforms = [...token.transforms];
      map.set(token.name, entry);
    } else {
      if (!existing.choices && token.choices) {
        existing.choices = token.choices;
      }
      if (existing.defaultValue === undefined && token.defaultValue !== undefined) {
        existing.defaultValue = token.defaultValue;
      }
      if (!existing.varType || existing.varType === "flag") {
        if (token.varType) existing.varType = token.varType;
      }
      if (!existing.pattern && token.pattern) existing.pattern = token.pattern;
      if (token.required) existing.required = true;
      if (!existing.transforms && token.transforms) {
        existing.transforms = [...token.transforms];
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

function isTruthyCondition(val: string | undefined): boolean {
  if (val === undefined) return false;
  const trimmed = val.trim().toLowerCase();
  if (!trimmed || trimmed === "false" || trimmed === "0" || trimmed === "no" || trimmed === "off") {
    return false;
  }
  return true;
}

function resolveBuiltin(name: "date" | "iso" | "uuid", ctx?: RenderContext): string {
  const now = ctx?.now ?? new Date();
  if (name === "date") return now.toISOString().slice(0, 10);
  if (name === "iso") return now.toISOString();
  if (ctx?.uuid) return ctx.uuid;
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `00000000-0000-4000-8000-${Math.random().toString(16).slice(2, 14).padEnd(12, "0")}`;
}

export function renderTemplate(
  body: string,
  values: Record<string, string | undefined>,
  context?: RenderContext
): RenderResult {
  const vars = extractVariables(body);
  const varMeta = new Map(vars.map((v) => [v.name, v]));
  const unresolvedSet = new Set<string>();
  const usedDefaultsSet = new Set<string>();

  const tokens = tokenizeTemplate(body);
  let output = "";

  // Stack for nested {{#if}} / {{#unless}} / {{#else}} blocks
  interface BlockState {
    kind: "if" | "unless";
    condMet: boolean;
    inElse: boolean;
    parentActive: boolean;
  }
  const stack: BlockState[] = [];
  const isActive = () => {
    if (stack.length === 0) return true;
    const top = stack[stack.length - 1];
    return top.parentActive && (top.inElse ? !top.condMet : top.condMet);
  };

  for (const token of tokens) {
    if (token.type === "control") {
      if (token.directive === "if" || token.directive === "unless") {
        const meta = token.condition ? varMeta.get(token.condition) : undefined;
        const rawVal = token.condition ? values[token.condition] ?? meta?.defaultValue : undefined;
        const truthy = isTruthyCondition(rawVal);
        stack.push({
          kind: token.directive,
          condMet: token.directive === "if" ? truthy : !truthy,
          inElse: false,
          parentActive: isActive(),
        });
      } else if (token.directive === "else") {
        if (stack.length > 0) {
          stack[stack.length - 1].inElse = true;
        }
      } else if (token.directive === "endif" || token.directive === "endunless") {
        if (stack.length > 0) stack.pop();
      }
      continue;
    }

    if (!isActive()) continue;

    if (token.type === "text") {
      output += token.value;
      continue;
    }

    if (token.type === "builtin") {
      output += resolveBuiltin(token.name, context);
      continue;
    }

    const provided = values[token.name];
    if (provided !== undefined && provided.length > 0) {
      output += applyTransforms(provided, token.transforms);
      continue;
    }

    const meta = varMeta.get(token.name);
    const fallback = token.defaultValue ?? meta?.defaultValue;
    if (fallback !== undefined && fallback.length > 0) {
      usedDefaultsSet.add(token.name);
      output += applyTransforms(fallback, token.transforms);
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function lineOfOffset(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) {
    if (text[i] === "\n") line += 1;
  }
  return line;
}

/**
 * Validates template syntax (unclosed braces, unmatched conditionals, bad regex/transforms)
 * and optional user-provided variable values (types, choices, required fields).
 */
export function validateTemplate(
  body: string,
  values?: Record<string, string | undefined>
): TemplateValidationResult {
  const issues: TemplateValidationIssue[] = [];

  // 1. Check unclosed {{
  let pos = 0;
  while (pos < body.length) {
    const open = body.indexOf("{{", pos);
    if (open === -1) break;
    const close = body.indexOf("}}", open + 2);
    if (close === -1) {
      issues.push({
        severity: "error",
        code: "unclosed-brace",
        message: "Unclosed template brace `{{` found.",
        line: lineOfOffset(body, open),
      });
      break;
    }
    const inner = body.slice(open + 2, close).trim();
    const line = lineOfOffset(body, open);

    // Check unknown transforms when arrow syntax is used
    if (inner.includes("->")) {
      const parts = inner.split(/\s*->\s*/);
      for (let i = 1; i < parts.length; i += 1) {
        const t = parts[i].trim().toLowerCase();
        if (!VALID_TRANSFORMS.has(t as TemplateTransform)) {
          issues.push({
            severity: "error",
            code: "unknown-transform",
            message: `Unknown transform "${t}". Valid: ${Array.from(VALID_TRANSFORMS).join(", ")}.`,
            line,
          });
        }
      }
    }

    // Validate regex pattern syntax
    const regexMatch = inner.match(/:regex\((.+)\)/i);
    if (regexMatch) {
      try {
        new RegExp(regexMatch[1]);
      } catch {
        issues.push({
          severity: "error",
          code: "invalid-regex",
          message: `Invalid regex pattern "${regexMatch[1]}".`,
          line,
        });
      }
    }

    pos = close + 2;
  }

  // 2. Check matched conditionals via tokens
  const tokens = tokenizeTemplate(body);
  const blockStack: Array<{ directive: "if" | "unless" }> = [];
  for (const tok of tokens) {
    if (tok.type !== "control") continue;
    if (tok.directive === "if" || tok.directive === "unless") {
      blockStack.push({ directive: tok.directive });
    } else if (tok.directive === "else") {
      if (blockStack.length === 0) {
        issues.push({
          severity: "error",
          code: "stray-else",
          message: "Found `{{#else}}` without a matching `{{#if}}` or `{{#unless}}`.",
        });
      }
    } else if (tok.directive === "endif") {
      const top = blockStack.pop();
      if (!top || top.directive !== "if") {
        issues.push({
          severity: "error",
          code: "unmatched-endif",
          message: "Found `{{/if}}` without a matching `{{#if}}`.",
        });
      }
    } else if (tok.directive === "endunless") {
      const top = blockStack.pop();
      if (!top || top.directive !== "unless") {
        issues.push({
          severity: "error",
          code: "unmatched-endunless",
          message: "Found `{{/unless}}` without a matching `{{#unless}}`.",
        });
      }
    }
  }
  for (const unclosed of blockStack) {
    issues.push({
      severity: "error",
      code: "unclosed-block",
      message: `Unclosed \`{{#${unclosed.directive}}}\` block — add \`{{/${unclosed.directive}}}\`.`,
    });
  }

  // 3. Validate supplied values against extracted variable rules
  if (values) {
    const vars = extractVariables(body);
    for (const v of vars) {
      if (v.varType === "flag") continue;
      const provided = values[v.name];
      const effective = provided !== undefined && provided.length > 0 ? provided : v.defaultValue;

      if ((!effective || effective.trim().length === 0) && (v.required || v.varType === "required")) {
        issues.push({
          severity: "error",
          code: "required",
          variable: v.name,
          message: `Variable "${v.name}" is required.`,
        });
        continue;
      }

      if (!effective || effective.trim().length === 0) continue;

      if (v.varType === "number" && !/^-?\d+(\.\d+)?$/.test(effective.trim())) {
        issues.push({
          severity: "error",
          code: "invalid-number",
          variable: v.name,
          message: `Variable "${v.name}" must be a valid number.`,
        });
      } else if (v.varType === "email" && !EMAIL_RE.test(effective.trim())) {
        issues.push({
          severity: "error",
          code: "invalid-email",
          variable: v.name,
          message: `Variable "${v.name}" must be a valid email address.`,
        });
      } else if (v.varType === "url") {
        try {
          const parsedUrl = new URL(effective.trim());
          if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
            throw new Error("bad proto");
          }
        } catch {
          issues.push({
            severity: "error",
            code: "invalid-url",
            variable: v.name,
            message: `Variable "${v.name}" must be a valid http(s) URL.`,
          });
        }
      } else if (v.varType === "regex" && v.pattern) {
        try {
          const re = new RegExp(v.pattern);
          if (!re.test(effective)) {
            issues.push({
              severity: "error",
              code: "pattern-mismatch",
              variable: v.name,
              message: `Variable "${v.name}" does not match pattern /${v.pattern}/.`,
            });
          }
        } catch {
          // Syntax error already reported above
        }
      }

      if (v.choices && v.choices.length > 0 && !v.choices.includes(effective)) {
        issues.push({
          severity: "warning",
          code: "choice-mismatch",
          variable: v.name,
          message: `Variable "${v.name}" is outside suggested choices (${v.choices.join(", ")}).`,
        });
      }
    }
  }

  return {
    valid: !issues.some((i) => i.severity === "error"),
    issues,
  };
}
