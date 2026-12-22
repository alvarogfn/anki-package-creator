import { BackupPayloadSchema, type BackupPayload, type WorkspaceData } from "lib/schemas";

export function downloadBackupJson(data: WorkspaceData): string {
  const exportedAt = new Date().toISOString();
  const payload: BackupPayload = {
    app: "anki-package-creator",
    data: {
      ...data,
      settings: {
        ...data.settings,
        lastBackupAt: exportedAt,
      },
    },
    exportedAt,
    version: 1,
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const dateStamp = exportedAt.slice(0, 10);

  const link = document.createElement("a");
  link.href = url;
  link.download = `anki-backup-${dateStamp}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return exportedAt;
}

export async function parseBackupFile(file: File): Promise<BackupPayload> {
  const text = await file.text();
  let json: unknown;

  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("O arquivo selecionado não é um JSON válido.");
  }

  const parsed = BackupPayloadSchema.safeParse(json);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue?.path.join(".") || "raiz";
    throw new Error(
      `Backup inválido em "${path}": ${firstIssue?.message ?? "estrutura incompatível."}`,
    );
  }

  return parsed.data;
}
