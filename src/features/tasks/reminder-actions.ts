"use server";

import { revalidatePath } from "next/cache";

import {
  createReminder,
  deleteReminder,
  updateReminder,
} from "@/features/tasks/data";
import {
  reminderChannels,
  reminderHorizons,
  type ReminderChannel,
  type ReminderHorizon,
} from "@/types/tasks";

type Result = { ok: true } | { ok: false; error: string };

export type ReminderDraft = {
  title: string;
  /** Valor de `datetime-local`, no horário de São Paulo. */
  remindAt: string;
  channel: ReminderChannel;
  horizon: ReminderHorizon;
};

function parseDateTimeToISO(dateTimeLocalStr: string, timeZoneOffset = "-03:00") {
  if (!dateTimeLocalStr) {
    throw new Error("Selecione data e hora para o lembrete.");
  }
  if (dateTimeLocalStr.includes("Z")) {
    return dateTimeLocalStr;
  }
  let formatted = dateTimeLocalStr;
  if (dateTimeLocalStr.split(":").length === 2) {
    formatted += ":00";
  }
  const dateObj = new Date(formatted + timeZoneOffset);
  if (isNaN(dateObj.getTime())) {
    throw new Error("Data e hora inválidas.");
  }
  return dateObj.toISOString();
}

function failure(error: unknown, fallback: string) {
  return {
    ok: false as const,
    error: error instanceof Error ? error.message : fallback,
  };
}

/** Cria (sem `reminderId`) ou atualiza um lembrete da tarefa. */
export async function saveReminderAction(
  taskId: string,
  draft: ReminderDraft,
  reminderId?: string,
): Promise<Result> {
  try {
    if (!reminderChannels.includes(draft.channel)) {
      throw new Error("Canal de lembrete inválido.");
    }
    if (!reminderHorizons.includes(draft.horizon)) {
      throw new Error("Antecedência do lembrete inválida.");
    }

    const input = {
      taskId,
      title: draft.title.trim().slice(0, 200) || "Lembrete de tarefa",
      remindAt: parseDateTimeToISO(draft.remindAt.trim()),
      channel: draft.channel,
      horizon: draft.horizon,
    };

    if (reminderId) {
      await updateReminder({ id: reminderId, ...input });
    } else {
      await createReminder(input);
    }

    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível salvar o lembrete.");
  }
}

export async function removeReminderAction(
  taskId: string,
  reminderId: string,
): Promise<Result> {
  try {
    await deleteReminder(reminderId, taskId);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return failure(error, "Não foi possível remover o lembrete.");
  }
}
