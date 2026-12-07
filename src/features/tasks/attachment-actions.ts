"use server";

import { revalidatePath } from "next/cache";

import {
  createAttachment,
  deleteAttachment,
  updateAttachment,
} from "@/features/tasks/data";

type Result = { ok: true } | { ok: false; error: string };

function validateUrl(raw: string) {
  let url = raw.trim();
  if (!url) {
    throw new Error("Digite o link do anexo.");
  }

  // Sem protocolo, assume https.
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
  }

  try {
    new URL(url);
  } catch {
    throw new Error("O link fornecido não é válido.");
  }

  return url;
}

function failure(error: unknown, fallback: string) {
  return {
    ok: false as const,
    error: error instanceof Error ? error.message : fallback,
  };
}

/** Adiciona (sem `attachmentId`) ou edita um link da tarefa. */
export async function saveLinkAction(
  taskId: string,
  rawUrl: string,
  rawLabel: string,
  attachmentId?: string,
): Promise<Result> {
  try {
    const url = validateUrl(rawUrl);
    const label = rawLabel.trim() || null;

    if (attachmentId) {
      await updateAttachment({ id: attachmentId, taskId, label, url });
    } else {
      await createAttachment({ taskId, type: "link", label, url });
    }

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível salvar o link.");
  }
}

export async function removeAttachmentAction(
  taskId: string,
  attachmentId: string,
): Promise<Result> {
  try {
    await deleteAttachment(attachmentId, taskId);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível remover o anexo.");
  }
}
