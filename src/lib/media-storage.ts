import localforage from "localforage";

import { type MediaAsset } from "lib/schemas";

const mediaStore = localforage.createInstance({
  description: "Armazenamento local de imagens, GIFs e vídeos do Anki Package Creator",
  name: "anki-package-creator",
  storeName: "media",
});

const objectUrlCache = new Map<string, string>();

/**
 * Matches:
 * - `[[media:nome-hash.png]]`
 * - `[[media:nome-hash.png | width: 240px; border-radius: 12px;]]`
 */
export const MEDIA_TOKEN_REGEX = /\[\[media:([^\]|\s]+)(?:\s*\|\s*([^\]]*))?\]\]/g;

export function sanitizeBaseName(input: string): string {
  const cleaned = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "arquivo";
}

export function splitFilename(rawName: string): { baseName: string; ext: string } {
  const lastDot = rawName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === rawName.length - 1) {
    return { baseName: sanitizeBaseName(rawName), ext: "" };
  }
  return {
    baseName: sanitizeBaseName(rawName.slice(0, lastDot)),
    ext: rawName.slice(lastDot).toLowerCase(),
  };
}

export function buildMediaFilename(baseName: string, hash: string, ext: string): string {
  const cleanBase = sanitizeBaseName(baseName);
  return `${cleanBase}-${hash}${ext}`;
}

export async function computeShortHash(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", bytes.buffer as ArrayBuffer);
    const arr = Array.from(new Uint8Array(digest));
    return arr
      .slice(0, 4)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  let acc = 2166136261;
  for (let i = 0; i < bytes.length; i += 1) {
    acc ^= bytes[i] ?? 0;
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16).padStart(8, "0");
}

export async function saveMediaBytes(id: string, bytes: Uint8Array): Promise<void> {
  await mediaStore.setItem(id, bytes);
  const existingUrl = objectUrlCache.get(id);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    objectUrlCache.delete(id);
  }
}

export async function loadMediaBytes(id: string): Promise<null | Uint8Array> {
  const raw = await mediaStore.getItem<ArrayBuffer | Uint8Array>(id);
  if (!raw) return null;
  if (raw instanceof Uint8Array) return raw;
  return new Uint8Array(raw);
}

export async function deleteMediaBytes(id: string): Promise<void> {
  const existingUrl = objectUrlCache.get(id);
  if (existingUrl) {
    URL.revokeObjectURL(existingUrl);
    objectUrlCache.delete(id);
  }
  await mediaStore.removeItem(id);
}

export async function getMediaObjectUrl(asset: MediaAsset): Promise<null | string> {
  const cached = objectUrlCache.get(asset.id);
  if (cached) return cached;

  const bytes = await loadMediaBytes(asset.id);
  if (!bytes) return null;

  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: asset.mimeType });
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(asset.id, url);
  return url;
}

export function isVideoAsset(asset: MediaAsset): boolean {
  return asset.mimeType.startsWith("video/") || /\.(mp4|webm|ogg|mov)$/i.test(asset.ext);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeCustomCss(rawCss?: string): string {
  if (!rawCss) return "";
  // Allow `style="..."` shorthand as well as raw `prop: value; ...`
  let normalized = rawCss.trim();
  const styleAttrMatch = /^style\s*=\s*["']([\s\S]*?)["']$/i.exec(normalized);
  if (styleAttrMatch) {
    normalized = styleAttrMatch[1] ?? "";
  }
  // Decode quotes if Lexical escaped them
  normalized = normalized.replace(/&quot;/g, '"').replace(/&#39;/g, "'");

  return normalized
    .split(";")
    .map((decl) => decl.trim())
    .filter((decl) => {
      if (!decl || !decl.includes(":")) return false;
      const lower = decl.toLowerCase();
      if (
        lower.includes("javascript:") ||
        lower.includes("expression(") ||
        lower.includes("url(")
      ) {
        return false;
      }
      return true;
    })
    .join("; ");
}

function buildMediaStyle(defaultStyle: string, rawCustomCss?: string): string {
  const custom = sanitizeCustomCss(rawCustomCss);
  if (!custom) return defaultStyle;
  return `${defaultStyle}; ${custom};`;
}

export function extractReferencedMediaFilenames(content: string): string[] {
  const found = new Set<string>();
  MEDIA_TOKEN_REGEX.lastIndex = 0;
  let match: null | RegExpExecArray;
  while ((match = MEDIA_TOKEN_REGEX.exec(content)) !== null) {
    const filename = match[1]?.trim();
    if (filename) found.add(filename);
  }

  const srcRegex = /\bsrc=["']([^"']+)["']/gi;
  while ((match = srcRegex.exec(content)) !== null) {
    const filename = match[1]?.trim();
    if (
      filename &&
      !filename.startsWith("http") &&
      !filename.startsWith("data:") &&
      !filename.startsWith("blob:")
    ) {
      found.add(filename);
    }
  }

  return Array.from(found);
}

export function replaceMediaTokensForAnki(html: string, mediaList: MediaAsset[]): string {
  return html.replace(MEDIA_TOKEN_REGEX, (_match, rawFilename: string, rawCss?: string) => {
    const filename = rawFilename.trim();
    const asset = mediaList.find((m) => m.filename === filename);
    const customCss = sanitizeCustomCss(rawCss);
    const styleAttr = customCss ? ` style="${customCss};"` : "";
    if (asset && isVideoAsset(asset)) {
      return `<video src="${filename}" controls${styleAttr}></video>`;
    }
    return `<img src="${filename}" alt="${filename}"${styleAttr}>`;
  });
}

export async function replaceMediaTokensWithPreviewUrls(
  html: string,
  mediaList: MediaAsset[],
): Promise<string> {
  const byFilename = new Map<string, MediaAsset>();
  for (const asset of mediaList) {
    byFilename.set(asset.filename, asset);
  }

  const referenced = extractReferencedMediaFilenames(html);
  if (referenced.length === 0) return html;

  const urlMap = new Map<string, { asset: MediaAsset; url: string }>();
  for (const filename of referenced) {
    const asset = byFilename.get(filename);
    if (!asset) continue;
    const url = await getMediaObjectUrl(asset);
    if (url) {
      urlMap.set(filename, { asset, url });
    }
  }

  let output = html.replace(MEDIA_TOKEN_REGEX, (_match, rawFilename: string, rawCss?: string) => {
    const filename = rawFilename.trim();
    const entry = urlMap.get(filename);
    if (!entry) {
      return `<span style="background-color:#fef2f2;color:#991b1b;font-family:monospace;font-size:0.85em;padding:1px 5px;border-radius:4px;">Mídia não encontrada: ${filename}</span>`;
    }
    const style = buildMediaStyle(
      "max-width:100%; max-height:320px; border-radius:8px; display:block; margin:0.5rem 0",
      rawCss,
    );
    if (isVideoAsset(entry.asset)) {
      return `<video src="${entry.url}" controls style="${style}"></video>`;
    }
    return `<img src="${entry.url}" alt="${entry.asset.filename}" style="${style}" />`;
  });

  // Also resolve plain <img src="filename"> / <video src="filename"> references
  output = output.replace(/\bsrc=["']([^"']+)["']/gi, (full, rawFilename: string) => {
    const entry = urlMap.get(rawFilename.trim());
    return entry ? `src="${entry.url}"` : full;
  });

  return output;
}
