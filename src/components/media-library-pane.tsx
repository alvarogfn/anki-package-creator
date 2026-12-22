import { useRef, useState } from "react";

import { MediaPreviewModal } from "components/media-preview-modal";
import {
  buildMediaFilename,
  computeShortHash,
  formatFileSize,
  isVideoAsset,
  saveMediaBytes,
  splitFilename,
} from "lib/media-storage";
import { type MediaAsset } from "lib/schemas";
import { createId } from "lib/storage";

interface MediaLibraryPaneProps {
  media: MediaAsset[];
  onDeleteMedia: (asset: MediaAsset) => void;
  onInsertMediaRef?: (filename: string) => void;
  onRenameMedia: (asset: MediaAsset, newBaseName: string, newFilename: string) => void;
  onUploadMedia: (assets: MediaAsset[]) => void;
}

function getKindBadge(asset: MediaAsset): string {
  if (isVideoAsset(asset)) return "VID";
  if (asset.mimeType === "image/gif" || asset.ext === ".gif") return "GIF";
  return "IMG";
}

export function MediaLibraryPane({
  media,
  onDeleteMedia,
  onInsertMediaRef,
  onRenameMedia,
  onUploadMedia,
}: MediaLibraryPaneProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [editingId, setEditingId] = useState<null | string>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [previewAsset, setPreviewAsset] = useState<MediaAsset | null>(null);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    if (files.length === 0) return;

    setIsUploading(true);
    try {
      const created: MediaAsset[] = [];
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const hash = await computeShortHash(bytes);
        const { baseName, ext } = splitFilename(file.name);
        const safeExt = ext || (file.type.startsWith("video/") ? ".mp4" : ".png");
        const filename = buildMediaFilename(baseName, hash, safeExt);
        const id = createId();

        await saveMediaBytes(id, bytes);
        created.push({
          baseName,
          createdAt: new Date().toISOString(),
          ext: safeExt,
          filename,
          hash,
          id,
          mimeType: file.type || "application/octet-stream",
          size: bytes.byteLength,
        });
      }
      onUploadMedia(created);
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  }

  function startRename(asset: MediaAsset) {
    setEditingId(asset.id);
    setRenameDraft(asset.baseName);
  }

  function commitRename(asset: MediaAsset) {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    const nextFilename = buildMediaFilename(trimmed, asset.hash, asset.ext);
    if (nextFilename !== asset.filename) {
      onRenameMedia(asset, trimmed, nextFilename);
    }
    setEditingId(null);
  }

  return (
    <section aria-label="Biblioteca de mídia" className="flex min-h-0 flex-1 flex-col gap-2 pt-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-stone-500">
          Mídia ({media.length})
        </h2>

        <input
          accept="image/*,video/*,.gif"
          className="hidden"
          id="media-upload-input"
          multiple
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />
        <button
          className="cursor-pointer rounded-md bg-stone-100 px-2 py-1 text-[11px] font-medium text-stone-800 transition-colors hover:bg-stone-200 disabled:opacity-50"
          disabled={isUploading}
          id="btn-upload-media"
          onClick={() => fileInputRef.current?.click()}
          type="button"
        >
          {isUploading ? "Enviando…" : "+ Upload"}
        </button>
      </div>

      <ul className="m-0 flex min-h-0 flex-1 list-none flex-col gap-1.5 overflow-y-auto p-0 pr-0.5">
        {media.length === 0 ? (
          <li className="rounded-lg border border-dashed border-stone-200 p-3 text-center text-[11px] text-stone-400">
            Imagens, GIFs e vídeos salvos no IndexedDB. Use <code>@</code> no editor para
            autocompletar.
          </li>
        ) : (
          media.map((asset) => {
            const isEditing = editingId === asset.id;
            return (
              <li
                className="flex flex-col gap-1 rounded-lg border border-stone-200 bg-stone-50/70 p-2"
                key={asset.id}
              >
                {isEditing ? (
                  <form
                    className="flex items-center gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename(asset);
                    }}
                  >
                    <input
                      aria-label="Novo nome do arquivo"
                      autoFocus
                      className="min-w-0 flex-1 rounded border border-stone-300 bg-white px-1.5 py-0.5 font-mono text-[11px] outline-none focus:border-stone-500"
                      onChange={(e) => setRenameDraft(e.target.value)}
                      type="text"
                      value={renameDraft}
                    />
                    <span className="shrink-0 font-mono text-[10px] text-stone-400">
                      -{asset.hash}
                      {asset.ext}
                    </span>
                    <button
                      className="cursor-pointer rounded bg-stone-900 px-1.5 py-0.5 text-[10px] font-medium text-white"
                      type="submit"
                    >
                      OK
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      className="flex w-full cursor-pointer items-center gap-1.5 rounded-md border-0 bg-transparent p-0 text-left transition-colors hover:text-stone-950"
                      onClick={() => setPreviewAsset(asset)}
                      title={`Visualizar ${asset.filename}`}
                      type="button"
                    >
                      <span className="shrink-0 rounded bg-stone-200/80 px-1 py-0.5 font-mono text-[9px] font-semibold text-stone-700">
                        {getKindBadge(asset)}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-stone-800 underline-offset-2 hover:underline">
                        {asset.filename}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-1 text-[10px] text-stone-500">
                      <span>{formatFileSize(asset.size)}</span>
                      <div className="flex items-center gap-1">
                        {onInsertMediaRef ? (
                          <button
                            className="cursor-pointer rounded px-1 py-0.5 text-teal-800 hover:bg-teal-50"
                            onClick={() => onInsertMediaRef(asset.filename)}
                            onMouseDown={(e) => e.preventDefault()}
                            title="Inserir referência no cursor do editor"
                            type="button"
                          >
                            Inserir
                          </button>
                        ) : null}
                        <button
                          className="cursor-pointer rounded px-1 py-0.5 hover:bg-stone-200/70 hover:text-stone-900"
                          onClick={() => startRename(asset)}
                          title="Renomear (mantém o hash fixo)"
                          type="button"
                        >
                          Renomear
                        </button>
                        <button
                          className="cursor-pointer rounded px-1 py-0.5 text-red-700 hover:bg-red-50"
                          onClick={() => onDeleteMedia(asset)}
                          title="Remover arquivo"
                          type="button"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </li>
            );
          })
        )}
      </ul>

      <p className="m-0 text-[10px] leading-snug text-stone-400">
        CSS opcional: <code className="font-mono">[[media:arq | width: 240px]]</code>
      </p>

      <MediaPreviewModal
        asset={previewAsset}
        onClose={() => setPreviewAsset(null)}
        onInsertMediaRef={onInsertMediaRef}
      />
    </section>
  );
}
