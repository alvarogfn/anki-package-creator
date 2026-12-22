import { describe, expect, it } from "vitest";

import {
  buildMediaFilename,
  extractReferencedMediaFilenames,
  formatFileSize,
  replaceMediaTokensForAnki,
  sanitizeBaseName,
  splitFilename,
} from "lib/media-storage";
import type { MediaAsset } from "lib/schemas";

const sampleImage: MediaAsset = {
  baseName: "diagrama",
  createdAt: "2026-12-22T12:00:00.000Z",
  ext: ".png",
  filename: "diagrama-abc12345.png",
  hash: "abc12345",
  id: "media-1",
  mimeType: "image/png",
  size: 2048,
};

describe("media-storage helpers", () => {
  it("sanitizes base names into safe ASCII slugs", () => {
    expect(sanitizeBaseName("Gráfico Função 1°!")).toBe("grafico-funcao-1");
    expect(sanitizeBaseName("   ")).toBe("arquivo");
  });

  it("splits filenames into baseName and lowercase extension", () => {
    expect(splitFilename("Foto_Aula.JPG")).toEqual({ baseName: "foto_aula", ext: ".jpg" });
  });

  it("builds unique Anki-safe media filenames with fixed hash suffix", () => {
    expect(buildMediaFilename("diagrama", "abc12345", ".png")).toBe("diagrama-abc12345.png");
  });

  it("extracts referenced filenames from [[media:...]] tokens including custom CSS", () => {
    const content =
      "Veja [[media:diagrama-abc12345.png | width: 50%]] e [[media:diagrama-abc12345.png]]";
    expect(extractReferencedMediaFilenames(content)).toEqual(["diagrama-abc12345.png"]);
  });

  it("renders clean <img> tags without default inline styles when none are specified", () => {
    const output = replaceMediaTokensForAnki("[[media:diagrama-abc12345.png]]", [sampleImage]);
    expect(output).toContain('src="diagrama-abc12345.png"');
    expect(output).not.toContain("style=");
  });

  it("preserves user-provided inline CSS on exported <img> tags", () => {
    const output = replaceMediaTokensForAnki("[[media:diagrama-abc12345.png | width: 200px]]", [
      sampleImage,
    ]);
    expect(output).toContain('src="diagrama-abc12345.png"');
    expect(output).toContain("width: 200px");
  });

  it("formats byte sizes for human display", () => {
    expect(formatFileSize(500)).toBe("500 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
  });
});
