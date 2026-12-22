import { describe, expect, it } from "vitest";
import { computeLineDiff, summarizeDiff } from "../diff";
import { mergeVaultsByRevision, planVaultFileTree } from "../gitSync";
import { highlightCode } from "../highlight";
import {
  buildObsidianUri,
  exportObsidianMoc,
  exportSnippetToObsidianMd,
  exportVaultToMarkdownBundle,
  parseMarkdownBundle,
} from "../markdown";
import { createStarterVault } from "../presets";
import {
  fuzzyMatchScore,
  parseAdvancedQuery,
  searchSnippetsWithMeta,
} from "../search";
import {
  createSharePack,
  decodeSharePackFromHash,
  encodeSharePackToHash,
  parseSharePackJson,
} from "../share";
import {
  applyTransform,
  renderTemplate,
  validateTemplate,
} from "../template";
import { exportVaultToZip, importVaultFromZip } from "../zip";

describe("Template engine v2 — transforms, conditionals, built-ins & validation", () => {
  it("applies chained transforms accurately", () => {
    expect(applyTransform("  Hello World  ", "trim")).toBe("Hello World");
    expect(applyTransform("myServiceName", "kebab")).toBe("my-service-name");
    expect(applyTransform("hello world", "snake")).toBe("hello_world");
    expect(applyTransform("hello-world", "camel")).toBe("helloWorld");
    expect(applyTransform("hello_world", "pascal")).toBe("HelloWorld");
    expect(applyTransform("abc", "quote")).toBe('"abc"');

    const res = renderTemplate("pkg={{name -> trim -> kebab}} upper={{name -> trim -> upper}}", {
      name: "  My Cool App  ",
    });
    expect(res.output).toBe("pkg=my-cool-app upper=MY COOL APP");
  });

  it("renders {{#if}}, {{#else}}, {{#unless}} and built-in tokens", () => {
    const tpl = "run {{#if verbose}}--verbose{{#else}}--quiet{{/if}} {{#unless dry}}--apply{{/unless}} {{$date}} {{$uuid}}";
    const ctx = { now: new Date("2026-12-22T10:00:00.000Z"), uuid: "test-uuid-123" };

    const a = renderTemplate(tpl, { verbose: "true", dry: "" }, ctx);
    expect(a.output).toBe("run --verbose --apply 2026-12-22 test-uuid-123");

    const b = renderTemplate(tpl, { verbose: "", dry: "1" }, ctx);
    expect(b.output).toBe("run --quiet  2026-12-22 test-uuid-123");
  });

  it("detects syntax errors in templates", () => {
    expect(validateTemplate("echo {{unclosed").valid).toBe(false);
    expect(validateTemplate("{{#if debug}}echo hi").valid).toBe(false);
    expect(validateTemplate("{{/if}}").valid).toBe(false);
    expect(validateTemplate("{{name -> bogus}}").valid).toBe(false);
    expect(validateTemplate("{{id:regex([invalid)}}").valid).toBe(false);
    expect(validateTemplate("echo {{port:number=3000}}").valid).toBe(true);
  });

  it("validates typed values (number, email, url, regex, required, choices)", () => {
    const body =
      "{{port:number}} {{email:email}} {{api:url}} {{slug:regex(^[a-z0-9-]+$)}} {{token:required}} {{env|dev|prod}}";

    const bad = validateTemplate(body, {
      port: "abc",
      email: "not-an-email",
      api: "ftp://bad",
      slug: "BAD SLUG!",
      token: "",
      env: "staging",
    });
    expect(bad.valid).toBe(false);
    const codes = bad.issues.map((i) => i.code);
    expect(codes).toContain("invalid-number");
    expect(codes).toContain("invalid-email");
    expect(codes).toContain("invalid-url");
    expect(codes).toContain("pattern-mismatch");
    expect(codes).toContain("required");
    expect(codes).toContain("choice-mismatch");

    const good = validateTemplate(body, {
      port: "8080",
      email: "dev@byteserix.dev",
      api: "https://api.byteserix.dev",
      slug: "my-service-1",
      token: "tok_123",
      env: "prod",
    });
    expect(good.valid).toBe(true);
    expect(good.issues).toHaveLength(0);
  });
});

describe("Advanced full-text & fuzzy search", () => {
  const vault = createStarterVault();

  it("parses phrases, exclusions, multi-tags, has:vars, and has:history", () => {
    const parsed = parseAdvancedQuery('"kill port" tag:git tag:cli -tag:draft -kind:prompt has:vars has:history');
    expect(parsed.phrases).toEqual(["kill port"]);
    expect(parsed.tags).toEqual(["git", "cli"]);
    expect(parsed.excludeTags).toEqual(["draft"]);
    expect(parsed.excludeKinds).toEqual(["prompt"]);
    expect(parsed.hasVars).toBe(true);
    expect(parsed.hasHistory).toBe(true);
  });

  it("matches typos with fuzzyMatchScore and searchSnippetsWithMeta", () => {
    expect(fuzzyMatchScore("posgres", "postgresql").score).toBeGreaterThan(0);
    expect(fuzzyMatchScore("posgres", "postgresql").fuzzy).toBe(true);

    const results = searchSnippetsWithMeta(vault.snippets, "posgres", "pinned", { fuzzy: true });
    expect(results.length).toBeGreaterThan(0);
    expect(results.some((r) => r.snippet.slug === "pg-table-sizes")).toBe(true);
    expect(results.some((r) => r.matchType === "fuzzy")).toBe(true);
  });

  it("honors exclusions and exact phrases", () => {
    const res = searchSnippetsWithMeta(vault.snippets, "-kind:prompt -kind:sql kind:cli");
    expect(res.length).toBeGreaterThan(0);
    expect(res.every((r) => r.snippet.kind === "cli")).toBe(true);
  });
});

describe("Line diff & multi-language syntax highlighter", () => {
  it("computes accurate LCS line diffs and summary counts", () => {
    const lines = computeLineDiff("a\nb\nc", "a\nx\nc\nd");
    const stats = summarizeDiff(lines);
    expect(stats).toEqual({ added: 2, removed: 1, unchanged: 2 });
  });

  it("highlights TypeScript, SQL, Bash and SnipStack template variables", () => {
    const ts = highlightCode('export const port = {{port=3000}}; // comment', "typescript");
    expect(ts[0].some((t) => t.kind === "keyword" && t.value === "export")).toBe(true);
    expect(ts[0].some((t) => t.kind === "var" && t.value === "{{port=3000}}")).toBe(true);
    expect(ts[0].some((t) => t.kind === "comment")).toBe(true);

    const sql = highlightCode("SELECT * FROM {{table}} LIMIT 25; -- comment", "sql");
    expect(sql[0].some((t) => t.kind === "keyword" && t.value === "SELECT")).toBe(true);
    expect(sql[0].some((t) => t.kind === "number" && t.value === "25")).toBe(true);
    expect(sql[0].some((t) => t.kind === "var" && t.value === "{{table}}")).toBe(true);

    const sh = highlightCode('docker logs --tail 50 {{svc=api}}', "bash");
    expect(sh[0].some((t) => t.kind === "keyword" && t.value === "docker")).toBe(true);
    expect(sh[0].some((t) => t.kind === "operator" && t.value === "--tail")).toBe(true);
  });
});

describe("Share pack, ZIP round-trip, Obsidian MOC & Git sync merge", () => {
  const vault = createStarterVault();

  it("round-trips SharePack through URL hash and JSON", () => {
    const pack = createSharePack(vault.snippets.slice(0, 2), "Starter Duo", "ByteSerix");
    const hash = encodeSharePackToHash(pack);
    expect(hash.startsWith("#share=")).toBe(true);

    const decoded = decodeSharePackFromHash(hash);
    expect(decoded?.collectionName).toBe("Starter Duo");
    expect(decoded?.snippets).toHaveLength(2);
    expect(decoded?.snippets[0].history).toBeUndefined();

    expect(parseSharePackJson(JSON.stringify(pack))?.format).toBe("snipstack-share/v1");
    expect(parseSharePackJson("{}")).toBeNull();
  });

  it("exports and imports full vault via zero-dep PKZIP archive", async () => {
    const zipBytes = exportVaultToZip(vault, { includeGitFiles: true });
    expect(zipBytes[0]).toBe(0x50); // 'P'
    expect(zipBytes[1]).toBe(0x4b); // 'K'

    const imported = await importVaultFromZip(zipBytes);
    expect(["json", "mixed"]).toContain(imported.source);
    expect(imported.snippets.length).toBe(vault.snippets.length);
  });

  it("generates Obsidian MOC, related links, custom URI root & parses multi-snippet bundles", () => {
    const moc = exportObsidianMoc(vault, "DevVault");
    expect(moc).toContain(`# ${vault.name} · Map of Content`);
    expect(moc).toContain("[[DevVault/");

    const md = exportSnippetToObsidianMd(vault.snippets[0], {
      relatedSnippets: [vault.snippets[1]],
      includeFrontmatterV2: true,
      rootFolder: "DevVault",
    });
    expect(md).toContain("cssclasses: [snipstack-card]");
    expect(md).toContain("## Related");

    const uri = buildObsidianUri(vault.snippets[0], "MyObsidian", "DevVault");
    expect(uri).toContain("vault=MyObsidian");
    expect(uri).toContain("DevVault");

    const bundle = exportVaultToMarkdownBundle(vault);
    const parsedBundle = parseMarkdownBundle(bundle);
    expect(parsedBundle.length).toBe(vault.snippets.length);
  });

  it("plans canonical Git vault file tree and merges vaults by revision", () => {
    const tree = planVaultFileTree(vault);
    expect(tree.some((f) => f.path === "vault.snipstack.json")).toBe(true);
    expect(tree.some((f) => f.path === "00-SnipStack-Index.md")).toBe(true);
    expect(tree.some((f) => f.path.startsWith("snippets/"))).toBe(true);

    const local = createStarterVault();
    const remote = createStarterVault();
    remote.snippets[0] = {
      ...remote.snippets[0],
      body: "echo UPDATED FROM REMOTE",
      version: 3,
      updatedAt: "2099-01-01T00:00:00.000Z",
    };
    remote.snippets.push({
      ...remote.snippets[1],
      id: "sn_remote_only",
      slug: "remote-only-cmd",
      title: "Remote Only",
    });

    const { merged, added, updated, conflicts } = mergeVaultsByRevision(local, remote);
    expect(added).toBe(1);
    expect(updated).toBe(1);
    expect(conflicts[0]?.kept).toBe("remote");
    expect(merged.snippets.find((s) => s.slug === remote.snippets[0].slug)?.body).toBe(
      "echo UPDATED FROM REMOTE"
    );
  });
});
