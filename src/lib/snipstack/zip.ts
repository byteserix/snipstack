import { exportObsidianMoc, exportSnippetToObsidianMd, parseMarkdownBundle, parseMarkdownSnippet } from "./markdown";
import type { ObsidianConfig, Snippet, VaultDocument } from "./types";

export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8");

function writeUint16LE(view: DataView, offset: number, val: number) {
  view.setUint16(offset, val & 0xffff, true);
}

function writeUint32LE(view: DataView, offset: number, val: number) {
  view.setUint32(offset, val >>> 0, true);
}

function normalizeZipPath(raw: string): string {
  return raw.replace(/\\/g, "/").replace(/^\/+/, "");
}

/**
 * Pure zero-dependency PKZIP writer (Store method 0) compatible with macOS, Linux, Windows & Obsidian.
 */
export function createZipArchive(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanPath = normalizeZipPath(entry.path);
    const nameBytes = textEncoder.encode(cleanPath);
    const data = entry.data;
    const crc = crc32(data);
    const size = data.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    writeUint32LE(lv, 0, 0x04034b50); // signature
    writeUint16LE(lv, 4, 20); // version needed
    writeUint16LE(lv, 6, 0x0800); // UTF-8 flag
    writeUint16LE(lv, 8, 0); // Store method
    writeUint16LE(lv, 10, 0); // mod time
    writeUint16LE(lv, 12, 0x5421); // mod date
    writeUint32LE(lv, 14, crc);
    writeUint32LE(lv, 18, size);
    writeUint32LE(lv, 22, size);
    writeUint16LE(lv, 26, nameBytes.length);
    writeUint16LE(lv, 28, 0); // extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central directory header (46 bytes + filename)
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    writeUint32LE(cv, 0, 0x02014b50); // signature
    writeUint16LE(cv, 4, 20); // version made by
    writeUint16LE(cv, 6, 20); // version needed
    writeUint16LE(cv, 8, 0x0800); // UTF-8 flag
    writeUint16LE(cv, 10, 0); // Store method
    writeUint16LE(cv, 12, 0); // mod time
    writeUint16LE(cv, 14, 0x5421); // mod date
    writeUint32LE(cv, 16, crc);
    writeUint32LE(cv, 20, size);
    writeUint32LE(cv, 24, size);
    writeUint16LE(cv, 28, nameBytes.length);
    writeUint16LE(cv, 30, 0); // extra
    writeUint16LE(cv, 32, 0); // comment
    writeUint16LE(cv, 34, 0); // disk start
    writeUint16LE(cv, 36, 0); // internal attr
    writeUint32LE(cv, 38, 0); // external attr
    writeUint32LE(cv, 42, offset);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += localHeader.length + size;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  writeUint32LE(ev, 0, 0x06054b50); // EOCD signature
  writeUint16LE(ev, 4, 0);
  writeUint16LE(ev, 6, 0);
  writeUint16LE(ev, 8, entries.length);
  writeUint16LE(ev, 10, entries.length);
  writeUint32LE(ev, 12, centralSize);
  writeUint32LE(ev, 16, offset);
  writeUint16LE(ev, 20, 0);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let cursor = 0;
  for (const p of localParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  for (const p of centralParts) {
    out.set(p, cursor);
    cursor += p.length;
  }
  out.set(eocd, cursor);
  return out;
}

async function inflateRawDeflate(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== "undefined") {
    const ds = new DecompressionStream("deflate-raw");
    const stream = new Blob([compressed.slice().buffer]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  throw new Error("Deflate-compressed ZIP entries require DecompressionStream support.");
}

/**
 * Pure browser-safe PKZIP reader supporting Store (0) and Deflate (8 via DecompressionStream).
 */
export async function readZipArchive(bytes: Uint8Array): Promise<ZipEntry[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate EOCD record from the end
  let eocdOffset = -1;
  const searchStart = Math.max(0, bytes.length - 65558);
  for (let i = bytes.length - 22; i >= searchStart; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid ZIP archive: end of central directory not found.");
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);
  const results: ZipEntry[] = [];

  for (let i = 0; i < entryCount; i += 1) {
    if (cdOffset + 46 > bytes.length || view.getUint32(cdOffset, true) !== 0x02014b50) {
      break;
    }
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOffset = view.getUint32(cdOffset + 42, true);

    const name = textDecoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith("/")) continue; // directory entry
    if (localOffset + 30 > bytes.length || view.getUint32(localOffset, true) !== 0x04034b50) {
      continue;
    }
    const lhNameLen = view.getUint16(localOffset + 26, true);
    const lhExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
    const rawSlice = bytes.subarray(dataStart, dataStart + compSize);

    let data: Uint8Array;
    if (method === 0) {
      data = rawSlice.slice();
    } else if (method === 8) {
      data = await inflateRawDeflate(rawSlice);
    } else {
      throw new Error(`Unsupported ZIP compression method (${method}) for "${name}".`);
    }

    results.push({ path: name, data });
  }

  return results;
}

/**
 * Exports a full SnipStack vault as a portable ZIP containing JSON backup, Obsidian MOC, and folder-structured Markdown notes.
 */
export function exportVaultToZip(
  vault: VaultDocument,
  options?: { obsidian?: ObsidianConfig; includeGitFiles?: boolean }
): Uint8Array {
  const entries: ZipEntry[] = [];
  const rootFolder = options?.obsidian?.rootFolder?.trim() || "SnipStack";
  const includeRelated = options?.obsidian?.includeRelatedLinks ?? true;

  entries.push({
    path: "vault.snipstack.json",
    data: textEncoder.encode(JSON.stringify(vault, null, 2) + "\n"),
  });

  entries.push({
    path: `${rootFolder}/00-SnipStack-Index.md`,
    data: textEncoder.encode(exportObsidianMoc(vault, rootFolder)),
  });

  for (const snippet of vault.snippets) {
    const folderPath = (snippet.folder || "general").replace(/^\/+|\/+$/g, "");
    const related = includeRelated
      ? vault.snippets
          .filter(
            (other) =>
              other.id !== snippet.id &&
              (other.folder === snippet.folder ||
                other.tags.some((t) => snippet.tags.includes(t)))
          )
          .slice(0, 5)
      : [];
    const md = exportSnippetToObsidianMd(snippet, {
      relatedSnippets: related,
      includeFrontmatterV2: true,
    });
    entries.push({
      path: `${rootFolder}/${folderPath}/${snippet.slug}.md`,
      data: textEncoder.encode(md),
    });
  }

  if (options?.includeGitFiles) {
    entries.push({
      path: "README.md",
      data: textEncoder.encode(
        `# ${vault.name}\n\nPortable SnipStack developer knowledge vault (${vault.snippets.length} snippets).\n\n` +
          `Sync with Git:\n\`\`\`bash\npnpm snipstack git-sync status .\npnpm snipstack git-sync pull .\npnpm snipstack git-sync push . --file vault.snipstack.json\n\`\`\`\n`
      ),
    });
    entries.push({
      path: ".gitignore",
      data: textEncoder.encode(".DS_Store\nThumbs.db\n*.tmp\n"),
    });
  }

  return createZipArchive(entries);
}

export async function importVaultFromZip(bytes: Uint8Array): Promise<{
  snippets: Snippet[];
  vaultName?: string;
  source: "json" | "markdown" | "mixed";
}> {
  const entries = await readZipArchive(bytes);
  let jsonSnippets: Snippet[] = [];
  let vaultName: string | undefined;
  const mdSnippets: Snippet[] = [];

  for (const entry of entries) {
    const lower = entry.path.toLowerCase();
    const text = textDecoder.decode(entry.data);
    if (lower.endsWith("vault.snipstack.json") || lower.endsWith(".snipstack.json")) {
      try {
        const parsed = JSON.parse(text) as VaultDocument;
        if (
          (parsed?.schemaVersion === "snipstack/v1" ||
            parsed?.schemaVersion === "snipstack/v2") &&
          Array.isArray(parsed.snippets)
        ) {
          jsonSnippets = parsed.snippets;
          vaultName = parsed.name;
        }
      } catch {
        // Skip invalid JSON
      }
      continue;
    }

    if (lower.endsWith(".md") && !lower.endsWith("00-snipstack-index.md") && !lower.endsWith("readme.md")) {
      const bundle = parseMarkdownBundle(text);
      if (bundle.length > 0) {
        mdSnippets.push(...bundle);
      } else {
        const single = parseMarkdownSnippet(text);
        if (single) mdSnippets.push(single);
      }
    }
  }

  if (jsonSnippets.length > 0 && mdSnippets.length === 0) {
    return { snippets: jsonSnippets, vaultName, source: "json" };
  }
  if (jsonSnippets.length === 0 && mdSnippets.length > 0) {
    return { snippets: mdSnippets, vaultName, source: "markdown" };
  }

  // Merge preferring JSON metadata and appending any Markdown-only notes
  const bySlug = new Map(jsonSnippets.map((s) => [s.slug, s]));
  for (const md of mdSnippets) {
    if (!bySlug.has(md.slug)) {
      bySlug.set(md.slug, md);
    }
  }
  return {
    snippets: Array.from(bySlug.values()),
    vaultName,
    source: jsonSnippets.length > 0 && mdSnippets.length > 0 ? "mixed" : "markdown",
  };
}
