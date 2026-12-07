"use server";

import { revalidatePath } from "next/cache";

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

// As ações devolvem o resultado: a tela já mudou antes (card e tela da tarefa).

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
