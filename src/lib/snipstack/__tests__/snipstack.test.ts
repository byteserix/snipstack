import { describe, expect, it } from "vitest";
import {
  buildObsidianUri,
  exportSnippetToObsidianMd,
  exportVaultToMarkdownBundle,
  parseMarkdownSnippet,
} from "../markdown";
import { STARTER_SNIPPETS, createStarterVault } from "../presets";
import { collectFacets, parseSearchQuery, searchSnippets } from "../search";
import {
  buildDefaultValues,
  extractVariables,
  renderTemplate,
  tokenizeTemplate,
} from "../template";

describe("Template engine", () => {
  it("extracts plain, default, and choice variables in order", () => {
    const body = "cmd {{target}} --port={{port=8080}} --env={{env|dev|prod}}";
    const vars = extractVariables(body);
    expect(vars).toEqual([
      { name: "target", defaultValue: undefined, choices: undefined },
      { name: "port", defaultValue: "8080", choices: undefined },
      { name: "env", defaultValue: "dev", choices: ["dev", "prod"] },
    ]);
  });

  it("deduplicates repeated variables and merges defaults", () => {
    const body = "echo {{name}} && greet {{ name=world }} && end {{name|world|team}}";
    const vars = extractVariables(body);
    expect(vars).toHaveLength(1);
    expect(vars[0]).toEqual({
      name: "name",
      defaultValue: "world",
      choices: ["world", "team"],
    });
  });

  it("tolerates whitespace inside braces and ignores invalid expressions", () => {
    const body = "ok {{  user_name = alice  }} bad {{not valid}} json {{}}";
    const vars = extractVariables(body);
    expect(vars).toEqual([
      { name: "user_name", defaultValue: "alice", choices: undefined },
    ]);
  });

  it("renders provided values and falls back to defaults", () => {
    const body = "kill -{{signal|TERM|KILL}} {{port=3000}}";
    const res = renderTemplate(body, { port: "8080" });
    expect(res.output).toBe("kill -TERM 8080");
    expect(res.usedDefaults).toEqual(["signal"]);
    expect(res.unresolved).toEqual([]);
  });

  it("tracks unresolved variables when neither value nor default exists", () => {
    const body = "INSERT INTO {{table}} ({{col=id}});";
    const res = renderTemplate(body, {});
    expect(res.output).toBe("INSERT INTO {{table}} (id);");
    expect(res.unresolved).toEqual(["table"]);
    expect(res.usedDefaults).toEqual(["col"]);
  });

  it("overrides choice default when user supplies another option", () => {
    const body = "kill -{{signal|TERM|KILL}} {{port=3000}}";
    const res = renderTemplate(body, { signal: "KILL", port: "9090" });
    expect(res.output).toBe("kill -KILL 9090");
    expect(res.unresolved).toHaveLength(0);
    expect(res.usedDefaults).toHaveLength(0);
  });

  it("buildDefaultValues pre-populates defaults and choice first options", () => {
    const defs = buildDefaultValues("{{a}} {{b=foo}} {{c|x|y}}");
    expect(defs).toEqual({ a: "", b: "foo", c: "x" });
  });

  it("tokenizes template into text and var tokens accurately", () => {
    const tokens = tokenizeTemplate("hi {{name=dev}}!");
    expect(tokens).toHaveLength(3);
    expect(tokens[0]).toEqual({ type: "text", value: "hi " });
    expect(tokens[1]).toMatchObject({ type: "var", name: "name", defaultValue: "dev" });
    expect(tokens[2]).toEqual({ type: "text", value: "!" });
  });

  it("leaves double braces untouched when expression is not a variable", () => {
    const res = renderTemplate("const x = {{invalid space}};", {});
    expect(res.output).toBe("const x = {{invalid space}};");
    expect(res.unresolved).toEqual([]);
  });
});

describe("Search & facets engine", () => {
  const vault = createStarterVault();

  it("parses kind, tag, folder, lang, and pinned operators", () => {
    const parsed = parseSearchQuery("kind:cli tag:git folder:git-ops lang:bash is:pinned reset");
    expect(parsed).toEqual({
      kind: "cli",
      tag: "git",
      folder: "git-ops",
      lang: "bash",
      pinnedOnly: true,
      terms: ["reset"],
    });
  });

  it("filters by kind:cli", () => {
    const res = searchSnippets(vault.snippets, "kind:cli");
    expect(res.length).toBeGreaterThanOrEqual(3);
    expect(res.every((s) => s.kind === "cli")).toBe(true);
  });

  it("filters by tag and free text together", () => {
    const res = searchSnippets(vault.snippets, "tag:postgres size");
    expect(res.length).toBe(1);
    expect(res[0].slug).toBe("pg-table-sizes");
  });

  it("filters pinned snippets via is:pinned", () => {
    const res = searchSnippets(vault.snippets, "is:pinned");
    expect(res.length).toBe(3);
    expect(res.every((s) => s.pinned)).toBe(true);
  });

  it("ranks title match ahead of body-only match", () => {
    const res = searchSnippets(vault.snippets, "port");
    expect(res[0].slug).toBe("kill-port");
  });

  it("sorts by popular usageCount and alphabetically", () => {
    const popular = searchSnippets(vault.snippets, "", "popular");
    expect(popular[0].usageCount).toBeGreaterThanOrEqual(popular[1].usageCount);

    const alpha = searchSnippets(vault.snippets, "", "alpha");
    expect(alpha[0].title.localeCompare(alpha[1].title)).toBeLessThanOrEqual(0);
  });

  it("returns empty array when no snippet matches", () => {
    expect(searchSnippets(vault.snippets, "xyznonexistenttoken")).toEqual([]);
  });

  it("ignores unknown kind operator and treats it as text", () => {
    const parsed = parseSearchQuery("kind:bogus hello");
    expect(parsed.kind).toBeUndefined();
    expect(parsed.terms).toEqual(["kind:bogus", "hello"]);
  });

  it("computes vault facets accurately", () => {
    const facets = collectFacets(vault.snippets);
    expect(facets.total).toBe(12);
    expect(facets.pinned).toBe(3);
    expect(facets.byKind.cli + facets.byKind.code + facets.byKind.prompt + facets.byKind.sql).toBe(12);
    expect(facets.folders.some((f) => f.name === "postgres")).toBe(true);
    expect(facets.tags.some((t) => t.name === "git")).toBe(true);
  });
});

describe("Obsidian Markdown export & import", () => {
  const sample = STARTER_SNIPPETS[0];

  it("exports valid Obsidian Markdown with YAML frontmatter and variable table", () => {
    const md = exportSnippetToObsidianMd(sample);
    expect(md.startsWith("---\n")).toBe(true);
    expect(md).toContain(`slug: ${sample.slug}`);
    expect(md).toContain("## Variables");
    expect(md).toContain("| `port` | `3000` |");
    expect(md).toContain("```bash");
  });

  it("round-trips Obsidian Markdown back into a Snippet", () => {
    const md = exportSnippetToObsidianMd(sample);
    const parsed = parseMarkdownSnippet(md);
    expect(parsed).not.toBeNull();
    expect(parsed!.title).toBe(sample.title);
    expect(parsed!.slug).toBe(sample.slug);
    expect(parsed!.kind).toBe(sample.kind);
    expect(parsed!.language).toBe(sample.language);
    expect(parsed!.tags).toEqual(sample.tags);
    expect(parsed!.body).toBe(sample.body);
  });

  it("parses plain Markdown without frontmatter using fenced language", () => {
    const raw = "# Quick SQL\n\nCheck rows.\n\n```sql\nSELECT count(*) FROM {{table}};\n```";
    const parsed = parseMarkdownSnippet(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.title).toBe("Quick SQL");
    expect(parsed!.kind).toBe("sql");
    expect(parsed!.description).toBe("Check rows.");
  });

  it("exports full vault Markdown bundle", () => {
    const bundle = exportVaultToMarkdownBundle(createStarterVault());
    expect(bundle).toContain("# ByteSerix Personal Vault");
    expect(bundle).toContain("snipstack/v1");
    expect(bundle).toContain("12 snippets");
  });

  it("builds valid obsidian://new URI", () => {
    const uri = buildObsidianUri(sample, "MyVault");
    expect(uri.startsWith("obsidian://new?")).toBe(true);
    expect(uri).toContain("vault=MyVault");
    expect(uri).toContain("SnipStack%2Fkill-port");
  });

  it("returns null for empty markdown", () => {
    expect(parseMarkdownSnippet("   ")).toBeNull();
  });

  it("parses inline array tags in frontmatter", () => {
    const raw = `---\ntitle: Test\ntags: [alpha, beta]\n---\n\n\`\`\`ts\nconst a = 1;\n\`\`\``;
    const parsed = parseMarkdownSnippet(raw);
    expect(parsed?.tags).toEqual(["alpha", "beta"]);
  });
});

describe("Starter vault integrity", () => {
  const vault = createStarterVault();

  it("contains 12 snippets with unique ids and slugs", () => {
    expect(vault.schemaVersion).toBe("snipstack/v1");
    expect(vault.snippets).toHaveLength(12);
    expect(new Set(vault.snippets.map((s) => s.id)).size).toBe(12);
    expect(new Set(vault.snippets.map((s) => s.slug)).size).toBe(12);
  });

  it("covers all 4 snippet kinds", () => {
    const kinds = new Set(vault.snippets.map((s) => s.kind));
    expect(kinds).toEqual(new Set(["code", "cli", "prompt", "sql"]));
  });

  it("every starter snippet renders cleanly with defaults", () => {
    for (const s of vault.snippets) {
      const defaults = buildDefaultValues(s.body);
      const rendered = renderTemplate(s.body, defaults);
      expect(rendered.output.length).toBeGreaterThan(0);
    }
  });

  it("kill-port renders cleanly with port and signal overrides", () => {
    const kill = vault.snippets.find((s) => s.slug === "kill-port")!;
    const out = renderTemplate(kill.body, { port: "8080", signal: "KILL" });
    expect(out.output).toContain("8080");
    expect(out.output).toContain("kill -KILL");
    expect(out.unresolved).toHaveLength(0);
  });

  it("createStarterVault returns fresh defensive copies", () => {
    const a = createStarterVault();
    const b = createStarterVault();
    a.snippets[0].tags.push("mutated");
    expect(b.snippets[0].tags).not.toContain("mutated");
  });
});
