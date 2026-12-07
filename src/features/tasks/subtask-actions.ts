"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createSubtask,
  deleteSubtask,
  listAttachments,
  listReminders,
  listSubtasks,
  setSubtaskCompletion,
  updateSubtaskTitle,
} from "@/features/tasks/data";
import type { Attachment, Reminder, Subtask } from "@/types/tasks";

function getText(formData: FormData, field: string) {
  const value = formData.get(field);

  return typeof value === "string" ? value.trim() : "";
}

function getTaskId(formData: FormData) {
  const taskId = getText(formData, "taskId");

  if (!taskId) {
    throw new Error("Tarefa inválida.");
  }

  return taskId;
}

function getSubtaskId(formData: FormData) {
  const subtaskId = getText(formData, "subtaskId");

  if (!subtaskId) {
    throw new Error("Subtarefa inválida.");
  }

  return subtaskId;
}

function getTitle(formData: FormData) {
  const title = getText(formData, "title");

  if (!title) {
    throw new Error("Digite um título para a subtarefa.");
  }

  return title;
}

function redirectToTask(
  taskId: string,
  kind: "error" | "message",
  message: string,
): never {
  redirect(
    `/tasks/${encodeURIComponent(taskId)}?${kind}=${encodeURIComponent(message)}`,
  );
}

function refreshTask(taskId: string) {
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/today");
}

export async function createSubtaskAction(formData: FormData) {
  let taskId = "";

  try {
    taskId = getTaskId(formData);
    await createSubtask(taskId, getTitle(formData));
  } catch (error) {
    redirectToTask(
      taskId,
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível adicionar a subtarefa.",
    );
  }

  refreshTask(taskId);
  redirectToTask(taskId, "message", "Subtarefa adicionada.");
}

export async function updateSubtaskAction(formData: FormData) {
  let taskId = "";

  try {
    taskId = getTaskId(formData);
    await updateSubtaskTitle(
      taskId,
      getSubtaskId(formData),
      getTitle(formData),
    );
  } catch (error) {
    redirectToTask(
      taskId,
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível editar a subtarefa.",
    );
  }

  refreshTask(taskId);
  redirectToTask(taskId, "message", "Subtarefa atualizada.");
}

export async function toggleSubtaskAction(formData: FormData) {
  let taskId = "";

  try {
    taskId = getTaskId(formData);
    await setSubtaskCompletion(
      taskId,
      getSubtaskId(formData),
      getText(formData, "isDone") === "true",
    );
  } catch (error) {
    redirectToTask(
      taskId,
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível atualizar a subtarefa.",
    );
  }

  refreshTask(taskId);
  redirectToTask(taskId, "message", "Checklist atualizado.");
}

export async function deleteSubtaskAction(formData: FormData) {
  let taskId = "";

  try {
    taskId = getTaskId(formData);
    await deleteSubtask(taskId, getSubtaskId(formData));
  } catch (error) {
    redirectToTask(
      taskId,
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível remover a subtarefa.",
    );
  }

  refreshTask(taskId);
  redirectToTask(taskId, "message", "Subtarefa removida.");
}

// --- Card aberto: as ações devolvem o resultado e a tela já mudou antes. ---

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

function failure(error: unknown, fallback: string) {
  return {
    ok: false as const,
    error: error instanceof Error ? error.message : fallback,
  };
}

/** Passos, lembretes e anexos de uma tarefa, carregados ao abrir o card. */
export async function loadTaskDetailsAction(taskId: string): Promise<
  Result<{
    attachments: Attachment[];
    reminders: Reminder[];
    subtasks: Subtask[];
  }>
> {
  try {
    const [subtasks, reminders, attachments] = await Promise.all([
      listSubtasks(taskId),
      listReminders(taskId),
      listAttachments(taskId),
    ]);

    return { ok: true, attachments, reminders, subtasks };
  } catch (error) {
    return failure(error, "Não foi possível carregar os detalhes.");
  }
}

export async function addSubtaskAction(
  taskId: string,
  title: string,
): Promise<Result<{ subtask: Subtask }>> {
  try {
    const clean = title.trim();

    if (!clean) {
      throw new Error("Digite um título para o passo.");
    }

    if (clean.length > 500) {
      throw new Error("O passo pode ter até 500 caracteres.");
    }

    const subtask = await createSubtask(taskId, clean);
    revalidatePath("/", "layout");
    return { ok: true, subtask };
  } catch (error) {
    return failure(error, "Não foi possível adicionar o passo.");
  }
}

export async function renameSubtaskAction(
  taskId: string,
  subtaskId: string,
  title: string,
): Promise<Result> {
  try {
    const clean = title.trim();

    if (!clean) {
      throw new Error("O passo não pode ficar vazio.");
    }

    if (clean.length > 500) {
      throw new Error("O passo pode ter até 500 caracteres.");
    }

    await updateSubtaskTitle(taskId, subtaskId, clean);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível renomear o passo.");
  }
}

export async function setSubtaskDoneAction(
  taskId: string,
  subtaskId: string,
  isDone: boolean,
): Promise<Result> {
  try {
    await setSubtaskCompletion(taskId, subtaskId, isDone);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível marcar o passo.");
  }
}

export async function removeSubtaskAction(
  taskId: string,
  subtaskId: string,
): Promise<Result> {
  try {
    await deleteSubtask(taskId, subtaskId);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível remover o passo.");
  }
}
