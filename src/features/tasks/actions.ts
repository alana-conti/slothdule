"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  archiveTask,
  createRewardItem,
  createTask,
  decideDayPlanTask,
  deleteTask,
  getTask,
  listCategories,
  listTasks,
  markRewardRedemptionDelivered,
  updateTask,
  redeemReward,
  setDayPlan,
} from "@/features/tasks/data";
import { isDayComplete } from "@/features/tasks/today";
import {
  taskPriorities,
  taskStatuses,
  workContexts,
  type TaskInput,
} from "@/types/tasks";

function getText(formData: FormData, field: string) {
  const value = formData.get(field);

  return typeof value === "string" ? value.trim() : "";
}

function getOptionalText(formData: FormData, field: string) {
  return getText(formData, field) || null;
}

function getEstimatedMinutes(formData: FormData) {
  const value = getText(formData, "estimatedMinutes");

  if (!value) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error("A estimativa deve ser um número inteiro positivo.");
  }

  return parsed;
}

function getPositiveInteger(formData: FormData, field: string, label: string) {
  const value = getText(formData, field);
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`${label} deve ser um número inteiro maior que zero.`);
  }

  return parsed;
}

function parseTaskInput(formData: FormData): TaskInput {
  const title = getText(formData, "title");
  const categoryId = getText(formData, "categoryId");
  const priority = getText(formData, "priority");
  const status = getText(formData, "status") || "todo";
  const workContext = getText(formData, "workContext") || "personal";

  if (!title || !categoryId) {
    throw new Error("Preencha título e categoria.");
  }

  if (!taskPriorities.includes(priority as TaskInput["priority"])) {
    throw new Error("Prioridade inválida.");
  }

  if (!taskStatuses.includes(status as TaskInput["status"])) {
    throw new Error("Status inválido.");
  }

  if (!workContexts.includes(workContext as TaskInput["workContext"])) {
    throw new Error("Contexto inválido.");
  }

  return {
    title,
    categoryId,
    // Vazio = sem data ("Sem pressa").
    dueDate: getOptionalText(formData, "dueDate"),
    priority: priority as TaskInput["priority"],
    status: status as TaskInput["status"],
    workContext: workContext as TaskInput["workContext"],
    description: getOptionalText(formData, "description"),
    startDate: getOptionalText(formData, "startDate"),
    dueTime: getOptionalText(formData, "dueTime"),
    estimatedMinutes: getEstimatedMinutes(formData),
  };
}

function getTaskId(formData: FormData) {
  const taskId = getText(formData, "taskId");

  if (!taskId) {
    throw new Error("Tarefa inválida.");
  }

  return taskId;
}

function redirectWithMessage(
  kind: "error" | "message",
  message: string,
  path = "/today",
): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`);
}

/** Carrega as categorias sob demanda (ex.: ao abrir o pop-up de nova tarefa). */
export async function listCategoriesAction() {
  return listCategories();
}

export type CreateTaskResult =
  | { ok: true; taskId: string; title: string }
  | { ok: false; error: string };

/**
 * Cria a tarefa sem redirecionar: quem chama decide o que mostrar (toast,
 * erro inline). O revalidatePath atualiza a tela em que a pessoa está.
 */
export async function createTaskAction(
  formData: FormData,
): Promise<CreateTaskResult> {
  let task;

  try {
    const subtasks = formData
      .getAll("subtasks")
      .map((value) => String(value).trim())
      .filter(Boolean);
    task = await createTask(parseTaskInput(formData), subtasks);
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Não foi possível criar a tarefa.",
    };
  }

  revalidatePath("/", "layout");

  return { ok: true, taskId: task.id, title: task.title };
}

export type TaskActionResult =
  | { ok: true; title: string; leavesAwarded: number }
  | { ok: false; error: string };

export type TaskStatusActionResult =
  | {
      ok: true;
      title: string;
      leavesAwarded: number;
      /** A conclusão fechou o dia: nada mais aberto para hoje. */
      dayComplete: boolean;
    }
  | { ok: false; error: string };

export type SimpleActionResult = { ok: true } | { ok: false; error: string };

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

/** Muda só o status, preservando o resto da tarefa. */
async function applyTaskStatus(
  taskId: string,
  status: string,
  pauseReason?: string | null,
) {
  if (!taskStatuses.includes(status as TaskInput["status"])) {
    throw new Error("Status inválido.");
  }

  const task = await getTask(taskId);

  if (!task) {
    throw new Error("Tarefa não encontrada.");
  }

  const result = await updateTask(taskId, {
    categoryId: task.categoryId,
    title: task.title,
    description: task.description,
    workContext: task.workContext,
    status: status as TaskInput["status"],
    priority: task.priority,
    startDate: task.startDate,
    dueDate: task.dueDate,
    dueTime: task.dueTime,
    estimatedMinutes: task.estimatedMinutes,
    pauseReason,
  });

  return { title: task.title, leavesAwarded: result.leavesAwarded };
}

/** Campos que a linha da lista edita sozinhos, sem abrir o formulário. */
export type TaskFieldsPatch = Partial<
  Pick<
    TaskInput,
    | "categoryId"
    | "dueDate"
    | "dueTime"
    | "estimatedMinutes"
    | "priority"
    | "title"
  >
>;

function validateFieldsPatch(patch: TaskFieldsPatch) {
  if (patch.title !== undefined) {
    const title = patch.title.trim();

    if (!title) {
      throw new Error("O título não pode ficar vazio.");
    }

    if (title.length > 500) {
      throw new Error("O título pode ter até 500 caracteres.");
    }
  }

  if (
    patch.priority !== undefined &&
    !taskPriorities.includes(patch.priority)
  ) {
    throw new Error("Prioridade inválida.");
  }

  if (patch.categoryId !== undefined && !patch.categoryId) {
    throw new Error("Escolha uma categoria.");
  }

  if (
    patch.dueDate !== undefined &&
    patch.dueDate !== null &&
    !/^\d{4}-\d{2}-\d{2}$/.test(patch.dueDate)
  ) {
    throw new Error("Informe um prazo válido.");
  }

  if (
    patch.dueTime !== undefined &&
    patch.dueTime !== null &&
    !/^\d{2}:\d{2}(:\d{2})?$/.test(patch.dueTime)
  ) {
    throw new Error("Informe um horário válido.");
  }

  if (
    patch.estimatedMinutes !== undefined &&
    patch.estimatedMinutes !== null &&
    (!Number.isInteger(patch.estimatedMinutes) || patch.estimatedMinutes < 0)
  ) {
    throw new Error("A estimativa deve ser um número inteiro positivo.");
  }
}

/** Muda prioridade, categoria, prazo ou estimativa, preservando o resto. */
export async function updateTaskFieldsAction(
  taskId: string,
  patch: TaskFieldsPatch,
): Promise<SimpleActionResult> {
  try {
    validateFieldsPatch(patch);

    const task = await getTask(taskId);

    if (!task) {
      throw new Error("Tarefa não encontrada.");
    }

    await updateTask(taskId, {
      categoryId: patch.categoryId ?? task.categoryId,
      title: patch.title?.trim() ?? task.title,
      description: task.description,
      workContext: task.workContext,
      status: task.status,
      priority: patch.priority ?? task.priority,
      startDate: task.startDate,
      dueDate: patch.dueDate !== undefined ? patch.dueDate : task.dueDate,
      dueTime: patch.dueTime !== undefined ? patch.dueTime : task.dueTime,
      estimatedMinutes:
        patch.estimatedMinutes !== undefined
          ? patch.estimatedMinutes
          : task.estimatedMinutes,
    });

    revalidatePath("/", "layout");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível atualizar a tarefa."),
    };
  }
}

/** Edição a partir da lista: devolve o resultado em vez de redirecionar. */
export async function updateTaskAction(
  formData: FormData,
): Promise<TaskActionResult> {
  try {
    const input = parseTaskInput(formData);
    const result = await updateTask(getTaskId(formData), input);

    revalidatePath("/", "layout");

    return { ok: true, title: input.title, leavesAwarded: result.leavesAwarded };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível atualizar a tarefa."),
    };
  }
}

/** Só enfeita a conclusão (som de dia completo): falhar aqui não é erro. */
async function checkDayComplete(taskId: string) {
  try {
    return isDayComplete(await listTasks(), taskId);
  } catch {
    return false;
  }
}

/** Mudança de status a partir da lista: sem redirecionar, para manter a tela. */
export async function changeTaskStatusAction(
  taskId: string,
  status: string,
  /** Só vale ao ir para "aguardando": o motivo da pausa (opcional). */
  pauseReason?: string | null,
): Promise<TaskStatusActionResult> {
  try {
    const result = await applyTaskStatus(taskId, status, pauseReason);
    const dayComplete =
      status === "done" ? await checkDayComplete(taskId) : false;

    revalidatePath("/", "layout");

    return { ok: true, ...result, dayComplete };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível atualizar o status."),
    };
  }
}

export async function updateTaskStatusAction(formData: FormData) {
  let taskId = "";
  let returnPath = "/today";
  let result;

  try {
    taskId = getTaskId(formData);
    returnPath =
      getText(formData, "returnTo") === "detail"
        ? `/tasks/${taskId}`
        : "/today";

    result = await applyTaskStatus(taskId, getText(formData, "status"));
  } catch (error) {
    redirectWithMessage(
      "error",
      errorMessage(error, "Não foi possível atualizar o status."),
      returnPath,
    );
  }

  revalidatePath("/today");
  revalidatePath(`/tasks/${taskId}`);
  revalidatePath("/rewards");

  if (result && result.leavesAwarded > 0) {
    redirectWithMessage(
      "message",
      `Tarefa concluída. +${result.leavesAwarded} Folhinhas para você.`,
      returnPath,
    );
  }

  redirectWithMessage("message", "Status atualizado.", returnPath);
}

export async function archiveTaskAction(
  taskId: string,
): Promise<SimpleActionResult> {
  try {
    await archiveTask(taskId);
    revalidatePath("/", "layout");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível arquivar a tarefa."),
    };
  }
}

/** Exclusão a partir da lista: sem redirecionar. */
export async function removeTaskAction(
  taskId: string,
): Promise<SimpleActionResult> {
  try {
    await deleteTask(taskId);
    revalidatePath("/", "layout");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível excluir a tarefa."),
    };
  }
}

export async function deleteTaskAction(formData: FormData) {
  try {
    await deleteTask(getTaskId(formData));
  } catch (error) {
    redirectWithMessage(
      "error",
      error instanceof Error ? error.message : "Não foi possível excluir a tarefa.",
    );
  }

  revalidatePath("/today");
  revalidatePath("/calendar");
  revalidatePath("/timeline");
  revalidatePath("/rewards");
  redirectWithMessage("message", "Tarefa excluída.");
}

export async function redeemRewardAction(formData: FormData) {
  const rewardItemId = formData.get("rewardItemId");
  if (typeof rewardItemId !== "string" || !rewardItemId) {
    redirectWithMessage("error", "Recompensa inválida.", "/rewards");
  }

  try {
    await redeemReward(rewardItemId);
  } catch (error) {
    redirectWithMessage(
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível resgatar a recompensa.",
      "/rewards",
    );
  }

  revalidatePath("/rewards");
  redirectWithMessage(
    "message",
    "Recompensa solicitada. A preguiça já anotou.",
    "/rewards",
  );
}

export async function createRewardItemAction(formData: FormData) {
  try {
    const title = getText(formData, "title");

    if (!title) {
      throw new Error("Dê um nome para a recompensa.");
    }

    await createRewardItem({
      title,
      description: getOptionalText(formData, "description"),
      cost: getPositiveInteger(formData, "cost", "O custo"),
      icon: getOptionalText(formData, "icon"),
    });
  } catch (error) {
    redirectWithMessage(
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível criar a recompensa.",
      "/rewards",
    );
  }

  revalidatePath("/rewards");
  redirectWithMessage("message", "Recompensa personalizada criada.", "/rewards");
}

export async function markRewardRedemptionDeliveredAction(formData: FormData) {
  const redemptionId = getText(formData, "redemptionId");

  if (!redemptionId) {
    redirectWithMessage("error", "Resgate inválido.", "/rewards");
  }

  try {
    await markRewardRedemptionDelivered(redemptionId);
  } catch (error) {
    redirectWithMessage(
      "error",
      error instanceof Error
        ? error.message
        : "Não foi possível finalizar o resgate.",
      "/rewards",
    );
  }

  revalidatePath("/rewards");
  redirectWithMessage("message", "Resgate marcado como finalizado.", "/rewards");
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Aceita ("Pôr no plano") ou recusa ("Agora não") uma tarefa no plano do dia. */
export async function decideDayPlanAction(
  taskId: string,
  planDate: string,
  inPlan: boolean,
): Promise<SimpleActionResult> {
  try {
    if (!DATE_KEY.test(planDate)) {
      throw new Error("Dia do plano inválido.");
    }

    await decideDayPlanTask(planDate, taskId, inPlan);
    revalidatePath("/", "layout");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível mudar o plano do dia."),
    };
  }
}

/** Salva o plano do dia na ordem dada (arrastar, "Aceitar todas"). */
export async function saveDayPlanAction(
  planDate: string,
  taskIds: string[],
): Promise<SimpleActionResult> {
  try {
    if (!DATE_KEY.test(planDate)) {
      throw new Error("Dia do plano inválido.");
    }

    await setDayPlan(planDate, taskIds);
    revalidatePath("/", "layout");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error, "Não foi possível salvar o plano do dia."),
    };
  }
}
