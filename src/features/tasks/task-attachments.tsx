"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { FormEvent } from "react";

import { useToast } from "@/components/sloth/toast";
import {
    removeAttachmentAction,
    saveLinkAction,
} from "@/features/tasks/attachment-actions";
import { AudioRecorder } from "@/features/tasks/audio-recorder";
import { FileUploader } from "@/features/tasks/file-uploader";
import {
    addButtonClasses,
    cancelButtonClasses,
    fieldClasses,
    panelClasses,
    panelLabel,
    removeButtonClasses,
    saveButtonClasses,
} from "@/features/tasks/task-reminders";
import type { Attachment, AttachmentType } from "@/types/tasks";

const TEMP_PREFIX = "novo-";

const typeIcons: Record<AttachmentType, string> = {
    link: "🔗",
    file: "📄",
    audio: "🎙️",
};

type Change =
    { type: "save"; attachment: Attachment } | { type: "remove"; id: string };

function applyChange(items: Attachment[], change: Change) {
    if (change.type === "remove") {
        return items.filter((item) => item.id !== change.id);
    }

    const exists = items.some((item) => item.id === change.attachment.id);

    return exists
        ? items.map((item) =>
              item.id === change.attachment.id ? change.attachment : item,
          )
        : [...items, change.attachment];
}

function formatSize(bytes: number | null) {
    if (!bytes) {
        return null;
    }

    return bytes < 1024 * 1024
        ? `${(bytes / 1024).toFixed(0)} KB`
        : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function defaultLabel(attachment: Attachment) {
    if (attachment.label) {
        return attachment.label;
    }

    return attachment.type === "link"
        ? attachment.url.replace(/^https?:\/\//, "")
        : attachment.type === "audio"
          ? "Gravação de áudio"
          : "Documento";
}

function LinkForm({
    initial,
    onCancel,
    onSubmit,
}: {
    initial?: Attachment;
    onCancel: () => void;
    onSubmit: (url: string, label: string) => void;
}) {
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        onSubmit(
            String(data.get("url") ?? ""),
            String(data.get("label") ?? ""),
        );
    }

    return (
        <form
            className="mt-2 grid gap-2 rounded-xl bg-sloth-beige/35 p-3"
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    onCancel();
                }
            }}
            onSubmit={handleSubmit}
        >
            <input
                aria-label="Link"
                autoFocus
                className={fieldClasses}
                defaultValue={initial?.url ?? ""}
                name="url"
                placeholder="https://…"
                required
            />
            <input
                aria-label="Nome do link"
                className={fieldClasses}
                defaultValue={initial?.label ?? ""}
                name="label"
                placeholder="Nome (opcional)"
            />
            <div className="flex justify-end gap-1">
                <button
                    className={cancelButtonClasses}
                    onClick={onCancel}
                    type="button"
                >
                    Cancelar
                </button>
                <button className={saveButtonClasses} type="submit">
                    {initial ? "Salvar" : "Adicionar"}
                </button>
            </div>
        </form>
    );
}

/** Links, documentos e áudios numa lista só; cada tipo se adiciona ao clicar. */
export function TaskAttachments({
    attachments,
    taskId,
}: {
    attachments: Attachment[];
    taskId: string;
}) {
    const { toast } = useToast();
    const [items, change] = useOptimistic(attachments, applyChange);
    const [, startTransition] = useTransition();
    const [adding, setAdding] = useState<AttachmentType | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);

    function run(
        optimistic: Change,
        call: () => Promise<{ ok: true } | { ok: false; error: string }>,
        errorTitle: string,
    ) {
        setAdding(null);
        setEditingId(null);
        startTransition(async () => {
            change(optimistic);

            let result: { ok: true } | { ok: false; error: string };

            try {
                result = await call();
            } catch {
                result = {
                    ok: false,
                    error: "Sem resposta do servidor. Tente de novo.",
                };
            }

            if (!result.ok) {
                toast({
                    description: result.error,
                    title: errorTitle,
                    tone: "error",
                });
            }
        });
    }

    function saveLink(rawUrl: string, rawLabel: string, current?: Attachment) {
        const url = rawUrl.trim();

        if (!url) {
            return;
        }

        const attachment: Attachment = {
            id: current?.id ?? `${TEMP_PREFIX}${crypto.randomUUID()}`,
            userId: current?.userId ?? "",
            taskId,
            type: "link",
            label: rawLabel.trim() || null,
            url: /^https?:\/\//i.test(url) ? url : `https://${url}`,
            mimeType: null,
            sizeBytes: null,
            createdAt: current?.createdAt ?? new Date().toISOString(),
        };

        run(
            { type: "save", attachment },
            () => saveLinkAction(taskId, url, rawLabel, current?.id),
            current
                ? "Não foi possível salvar o link"
                : "Não foi possível adicionar o link",
        );
    }

    function remove(attachment: Attachment) {
        run(
            { type: "remove", id: attachment.id },
            () => removeAttachmentAction(taskId, attachment.id),
            "Não foi possível remover o anexo",
        );
    }

    return (
        <section aria-label="Anexos" className={panelClasses}>
            <h2 className={panelLabel}>Anexos</h2>

            {items.length === 0 ? (
                <p className="mt-2 text-sm text-sloth-muted">
                    Guarde aqui links, documentos e áudios que ajudam nesta
                    tarefa.
                </p>
            ) : (
                <ul className="mt-1 divide-y divide-sloth-border/50">
                    {items.map((item) => {
                        const temp = item.id.startsWith(TEMP_PREFIX);
                        const label = defaultLabel(item);

                        if (editingId === item.id) {
                            return (
                                <li key={item.id}>
                                    <LinkForm
                                        initial={item}
                                        onCancel={() => setEditingId(null)}
                                        onSubmit={(url, newLabel) =>
                                            saveLink(url, newLabel, item)
                                        }
                                    />
                                </li>
                            );
                        }

                        return (
                            <li className="py-1.5" key={item.id}>
                                <div className="flex items-center gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="text-sm"
                                    >
                                        {typeIcons[item.type]}
                                    </span>
                                    {item.type === "audio" ? (
                                        <span className="min-w-0 flex-1 truncate text-sm text-sloth-ink">
                                            {label}
                                        </span>
                                    ) : (
                                        <a
                                            className="min-w-0 flex-1 truncate text-sm font-medium text-sloth-forest underline-offset-2 hover:underline"
                                            href={item.url}
                                            rel="noopener noreferrer"
                                            target="_blank"
                                            title={item.url}
                                        >
                                            {label}
                                            {item.type === "file" &&
                                            formatSize(item.sizeBytes) ? (
                                                <span className="font-normal text-sloth-muted">
                                                    {" "}
                                                    ·{" "}
                                                    {formatSize(item.sizeBytes)}
                                                </span>
                                            ) : null}
                                        </a>
                                    )}
                                    {item.type === "link" ? (
                                        <button
                                            aria-label={`Editar link: ${label}`}
                                            className="inline-flex min-h-8 shrink-0 cursor-pointer items-center rounded-lg px-2 text-xs font-medium text-sloth-muted transition hover:bg-sloth-beige/60 hover:text-sloth-forest disabled:cursor-wait"
                                            disabled={temp}
                                            onClick={() =>
                                                setEditingId(item.id)
                                            }
                                            type="button"
                                        >
                                            Editar
                                        </button>
                                    ) : null}
                                    <button
                                        aria-label={`Remover anexo: ${label}`}
                                        className={removeButtonClasses}
                                        disabled={temp}
                                        onClick={() => remove(item)}
                                        type="button"
                                    >
                                        <span aria-hidden="true">×</span>
                                    </button>
                                </div>
                                {item.type === "audio" ? (
                                    <audio
                                        className="mt-1 h-8 w-full"
                                        controls
                                        preload="none"
                                        src={item.url}
                                    />
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
            )}

            {adding === "link" ? (
                <LinkForm
                    onCancel={() => setAdding(null)}
                    onSubmit={(url, label) => saveLink(url, label)}
                />
            ) : adding === "file" ? (
                <FileUploader onDone={() => setAdding(null)} taskId={taskId} />
            ) : adding === "audio" ? (
                <AudioRecorder onDone={() => setAdding(null)} taskId={taskId} />
            ) : (
                <div className="-mx-2 mt-1 flex flex-wrap">
                    <button
                        className={addButtonClasses}
                        onClick={() => setAdding("link")}
                        type="button"
                    >
                        + Link
                    </button>
                    <button
                        className={addButtonClasses}
                        onClick={() => setAdding("file")}
                        type="button"
                    >
                        + Arquivo
                    </button>
                    <button
                        className={addButtonClasses}
                        onClick={() => setAdding("audio")}
                        type="button"
                    >
                        + Gravar áudio
                    </button>
                </div>
            )}
        </section>
    );
}
