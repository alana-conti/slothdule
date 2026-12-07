"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";

import { uploadAttachmentFile } from "@/lib/api/client";

type FileUploaderProps = {
  taskId: string;
  /** Fecha o formulário: depois de anexar ou ao cancelar. */
  onDone: () => void;
};

const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
]);

const maxFileSizeBytes = 20 * 1024 * 1024;

function formatFileSize(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FileUploader({ taskId, onDone }: FileUploaderProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const selectedFileDescription = useMemo(() => {
    if (!file) {
      return null;
    }

    return `${file.name} · ${formatFileSize(file.size)}`;
  }, [file]);

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setUploadError(null);
    setFile(null);

    if (!selected) {
      return;
    }

    if (!allowedMimeTypes.has(selected.type)) {
      setUploadError(
        "Formato não suportado. Envie PDF, Word, Excel, PowerPoint, TXT ou CSV.",
      );
      event.target.value = "";
      return;
    }

    if (selected.size > maxFileSizeBytes) {
      setUploadError("O documento deve ter no máximo 20 MB.");
      event.target.value = "";
      return;
    }

    setFile(selected);
    setLabel(selected.name.replace(/\.[^.]+$/, ""));
  };

  const uploadFile = async () => {
    if (!file) {
      setUploadError("Escolha um documento para anexar.");
      return;
    }

    try {
      setIsUploading(true);
      setUploadError(null);

      await uploadAttachmentFile(taskId, file, label || file.name);

      setFile(null);
      setLabel("");
      router.refresh();
      onDone();
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Erro ao fazer upload do documento.",
      );
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="mt-2 rounded-xl bg-sloth-beige/35 p-3">

      {uploadError ? (
        <p className="mb-3 text-xs font-semibold text-sloth-terracotta">
          {uploadError}
        </p>
      ) : null}

      <div className="grid gap-3">
        <div>
          <label
            className="mb-1.5 block text-xs font-semibold text-sloth-muted"
            htmlFor="document-file-input"
          >
            Documento
          </label>
          <input
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/csv"
            className="block w-full cursor-pointer rounded-xl border border-sloth-border bg-sloth-card px-3 py-2 text-xs text-sloth-muted file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-sloth-beige file:px-3 file:py-2 file:text-xs file:font-semibold file:text-sloth-forest hover:file:bg-sloth-moss/15"
            disabled={isUploading}
            id="document-file-input"
            onChange={onFileChange}
            type="file"
          />
          <p className="mt-1.5 text-[11px] leading-relaxed text-sloth-muted">
            Aceita PDF, Word, Excel, PowerPoint, TXT e CSV até 20 MB.
          </p>
        </div>

        {selectedFileDescription ? (
          <p className="rounded-xl bg-sloth-beige/25 px-3 py-2 text-xs font-medium text-sloth-muted">
            {selectedFileDescription}
          </p>
        ) : null}

        <div>
          <label
            className="mb-1.5 block text-xs font-semibold text-sloth-muted"
            htmlFor="document-label-input"
          >
            Nome
          </label>
          <input
            className="min-h-10 w-full rounded-lg border border-sloth-border bg-sloth-card px-3 text-xs font-medium outline-none focus:border-sloth-moss"
            disabled={isUploading}
            id="document-label-input"
            onChange={(event) => setLabel(event.target.value)}
            placeholder="Ex.: Briefing, contrato, referência..."
            type="text"
            value={label}
          />
        </div>

        <div className="flex justify-end gap-1">
          <button
            className="min-h-9 cursor-pointer rounded-lg px-3 text-sm font-medium text-sloth-muted transition hover:bg-sloth-beige/60"
            disabled={isUploading}
            onClick={onDone}
            type="button"
          >
            Cancelar
          </button>
          <button
            className="min-h-9 cursor-pointer rounded-lg bg-sloth-moss px-4 text-sm font-semibold text-white transition hover:bg-sloth-forest disabled:cursor-not-allowed disabled:opacity-55"
            disabled={!file || isUploading}
            onClick={uploadFile}
            type="button"
          >
            {isUploading ? "Enviando…" : "Anexar"}
          </button>
        </div>
      </div>
    </div>
  );
}
