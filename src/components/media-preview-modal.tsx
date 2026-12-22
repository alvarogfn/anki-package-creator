import { useEffect, useState } from "react";

import { Modal } from "components/modal";
import { formatFileSize, getMediaObjectUrl, isVideoAsset } from "lib/media-storage";
import { type MediaAsset } from "lib/schemas";

interface MediaPreviewModalProps {
  asset: MediaAsset | null;
  onClose: () => void;
  onInsertMediaRef?: (filename: string) => void;
}

export function MediaPreviewModal({ asset, onClose, onInsertMediaRef }: MediaPreviewModalProps) {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!asset) return;
    let active = true;
    void getMediaObjectUrl(asset).then((url) => {
      if (!active) return;
      setLoaded({ id: asset.id, url });
    });
    return () => {
      active = false;
    };
  }, [asset]);

  const isLoading = asset !== null && loaded?.id !== asset.id;
  const mediaUrl = asset && loaded?.id === asset.id ? loaded.url : null;
  const token = asset ? `[[media:${asset.filename}]]` : "";

  async function handleCopyToken() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in some contexts
    }
  }

  return (
    <Modal
      open={asset !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false);
          onClose();
        }
      }}
      title={asset ? asset.filename : "Visualizar mídia"}
      description={
        asset
          ? `${isVideoAsset(asset) ? "Vídeo" : asset.ext === ".gif" ? "GIF animado" : "Imagem"} • ${formatFileSize(asset.size)} • ${asset.mimeType}`
          : undefined
      }
      size="lg"
    >
      {asset ? (
        <div className="flex flex-col gap-4">
          <div className="flex min-h-48 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-stone-50 p-3">
            {isLoading ? (
              <span className="text-sm text-stone-500">Carregando mídia…</span>
            ) : !mediaUrl ? (
              <span className="text-sm text-red-700">
                Não foi possível carregar o arquivo do IndexedDB.
              </span>
            ) : isVideoAsset(asset) ? (
              <video
                src={mediaUrl}
                controls
                className="max-h-[60vh] max-w-full rounded-lg bg-black"
              />
            ) : (
              <img
                src={mediaUrl}
                alt={asset.filename}
                className="max-h-[60vh] max-w-full rounded-lg object-contain"
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
            <code className="min-w-0 flex-1 truncate font-mono text-xs text-stone-700">
              {token}
            </code>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                {copied ? "Copiado!" : "Copiar"}
              </button>
              {onInsertMediaRef ? (
                <button
                  type="button"
                  onClick={() => {
                    onInsertMediaRef(asset.filename);
                    onClose();
                  }}
                  className="btn-primary px-2.5 py-1 text-xs"
                >
                  Inserir no cursor
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
