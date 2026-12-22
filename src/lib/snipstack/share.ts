import type { Snippet } from "./types";

export interface SharePack {
  format: "snipstack-share/v1";
  createdAt: string;
  collectionName: string;
  author?: string;
  snippets: Snippet[];
}

export function createSharePack(
  snippets: Snippet[],
  collectionName = "Shared Snippet Pack",
  author?: string
): SharePack {
  const sanitized: Snippet[] = snippets.map((s) => ({
    ...s,
    tags: [...s.tags],
    history: undefined, // Keep share packs lightweight & privacy-clean
  }));
  return {
    format: "snipstack-share/v1",
    createdAt: new Date().toISOString(),
    collectionName: collectionName.trim() || "Shared Snippet Pack",
    ...(author?.trim() ? { author: author.trim() } : {}),
    snippets: sanitized,
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  let b64 = input.replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4 !== 0) b64 += "=";
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export function encodeSharePackToHash(pack: SharePack): string {
  const json = JSON.stringify(pack);
  const bytes = new TextEncoder().encode(json);
  return `#share=${bytesToBase64Url(bytes)}`;
}

export function decodeSharePackFromHash(hash: string): SharePack | null {
  try {
    const clean = hash.startsWith("#") ? hash.slice(1) : hash;
    if (!clean.startsWith("share=")) return null;
    const encoded = clean.slice(6).trim();
    if (!encoded) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder("utf-8").decode(bytes);
    return parseSharePackJson(json);
  } catch {
    return null;
  }
}

export function parseSharePackJson(raw: string): SharePack | null {
  try {
    const parsed = JSON.parse(raw) as SharePack;
    if (
      parsed?.format !== "snipstack-share/v1" ||
      !Array.isArray(parsed.snippets)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
