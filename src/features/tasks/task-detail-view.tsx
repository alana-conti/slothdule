"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";

import { useToast } from "@/components/sloth/toast";
import { ChipSelect } from "@/components/ui/chip-select";
import { clearFocusTask, getFocusState } from "@/features/focus/focus-store";
import {
    archiveTaskAction,
    changeTaskStatusAction,
    removeTaskAction,
    updateTaskFieldsAction,
} from "@/features/tasks/actions";
import type { TaskFieldsPatch } from "@/features/tasks/actions";
import { TaskAttachments } from "@/features/tasks/task-attachments";
import { TaskNote, TaskSteps } from "@/features/tasks/task-details";
import { priorityOptions } from "@/features/tasks/task-field-editor";
import { TaskReminders, panelClasses } from "@/features/tasks/task-reminders";
import {
    formatEstimatedMinutes,
    getTodayDateKey,
} from "@/features/tasks/today";
import { playCompletionSound, playDayCompleteSound } from "@/lib/audio/sounds";
import { calculatePriorityScore } from "@/lib/priority";
import {
    taskStatuses,
    type Attachment,
    type Category,
    type Reminder,
    type Subtask,
    type Task,
    type TaskStatus,
} from "@/types/tasks";

const statusLabels: Record<TaskStatus, string> = {
    todo: "A fazer",
    in_progress: "Em andamento",
    waiting: "Aguardando",
    done: "Feita",
    archived: "Arquivada",
};

const statusOptions = taskStatuses.map((value) => ({
    label: statusLabels[value],
    value,
}));

const chipClasses =
    "inline-flex min-h-6 items-center rounded-full bg-sloth-beige/70 px-2 py-0.5 text-sloth-ink/80";

const menuItemClasses =
    "flex min-h-10 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm transition hover:bg-sloth-beige/60 disabled:cursor-wait";

function formatDay(date: string) {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
}

const NO_REPLY = "Sem resposta do servidor. Tente de novo.";

type TaskDetailViewProps = {
    attachments: Attachment[];
    categories: Category[];
    reminders: Reminder[];
    subtasks: Subtask[];
    task: Task;
};

/**
 * A tela da tarefa: cabeçalho com chips, observações e passos à esquerda,
 * lembretes e anexos à direita. Tudo muda na hora; a API confirma ou desfaz.
 */
export function TaskDetailView({
    attachments,
    categories,
    reminders,
    subtasks,
    task,
}: TaskDetailViewProps) {
    const router = useRouter();
    const { toast } = useToast();
    const [pending, startTransition] = useTransition();
    const [status, setOptimisticStatus] = useOptimistic(task.status);
    const [fields, setOptimisticFields] = useOptimistic(
        {
            categoryId: task.categoryId,
            description: task.description,
            priority: task.priority,
            startDate: task.startDate,
        },
        (current, patch: TaskFieldsPatch) => ({ ...current, ...patch }),
    );
    const [menuOpen, setMenuOpen] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [editingStart, setEditingStart] = useState(false);

    const isDone = status === "done";
    const priority = calculatePriorityScore(
        { ...task, ...fields, status },
        getTodayDateKey(),
    );
    const categoryOptions = categories.map((item) => ({
        label: item.name,
        value: item.id,
    }));

    function changeStatus(next: TaskStatus) {
        if (next === status) {
            return;
        }

        // O som sai junto com o clique, sem esperar o servidor.
        if (next === "done") {
            playCompletionSound();
        }

        startTransition(async () => {
            setOptimisticStatus(next);

            const result = await changeTaskStatusAction(task.id, next).catch(
                () => ({ ok: false as const, error: NO_REPLY }),
            );

            if (!result.ok) {
                toast({
                    description: result.error,
                    title: "Não foi possível atualizar",
                    tone: "error",
                });
                return;
            }

            if (next !== "done") {
                toast({
                    description: `Agora está como ${statusLabels[next].toLowerCase()}.`,
                    title: "Status atualizado",
                });
                return;
            }

            if (getFocusState().session?.task?.id === task.id) {
                clearFocusTask();
            }

            if (result.dayComplete) {
                playDayCompleteSound();
            }

            toast({
                description:
                    result.leavesAwarded > 0
                        ? `Uma coisa de cada vez: +${result.leavesAwarded} Folhinhas para você.`
                        : `“${task.title}” está feita.`,
                title: "Tarefa concluída",
            });
        });
    }

    function saveFields(patch: TaskFieldsPatch) {
        startTransition(async () => {
            setOptimisticFields(patch);

            const result = await updateTaskFieldsAction(task.id, patch).catch(
                () => ({ ok: false as const, error: NO_REPLY }),
            );

            toast(
                result.ok
                    ? { title: "Tarefa atualizada" }
                    : {
                          description: result.error,
                          title: "Não foi possível atualizar",
                          tone: "error",
                      },
            );
        });
    }

    function archive() {
        setMenuOpen(false);
        startTransition(async () => {
            setOptimisticStatus("archived");

            const result = await archiveTaskAction(task.id).catch(() => ({
                ok: false as const,
                error: NO_REPLY,
            }));

            toast(
                result.ok
                    ? {
                          description: `“${task.title}” foi para o Histórico.`,
                          title: "Tarefa arquivada",
                      }
                    : {
                          description: result.error,
                          title: "Não foi possível arquivar",
                          tone: "error",
                      },
            );
        });
    }

    function remove() {
        startTransition(async () => {
            const result = await removeTaskAction(task.id).catch(() => ({
                ok: false as const,
                error: NO_REPLY,
            }));

            if (!result.ok) {
                toast({
                    description: result.error,
                    title: "Não foi possível excluir",
                    tone: "error",
                });
                return;
            }

            toast({
                description: `“${task.title}” foi removida da sua lista.`,
                title: "Tarefa excluída",
            });
            router.push("/today");
        });
    }

    return (
        <>
            <Link
                className="-ml-2 inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-sm font-medium text-sloth-forest transition hover:bg-sloth-beige"
                href="/today"
            >
                <span aria-hidden="true">←</span> Hoje
            </Link>

            <header className={`mt-2 ${panelClasses}`}>
                <div className="flex items-start gap-3">
                    <button
                        aria-label={
                            isDone ? "Reabrir tarefa" : "Concluir tarefa"
                        }
                        aria-pressed={isDone}
                        className={`mt-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 text-xs text-white transition ${
                            isDone
                                ? "border-sloth-leaf bg-sloth-leaf"
                                : "border-sloth-border hover:border-sloth-leaf hover:bg-sloth-leaf/10"
                        }`}
                        onClick={() => changeStatus(isDone ? "todo" : "done")}
                        type="button"
                    >
                        {isDone ? <span aria-hidden="true">✓</span> : null}
                    </button>
                    <h1
                        className={`min-w-0 flex-1 text-xl font-semibold tracking-[-0.02em] break-words sm:text-2xl ${
                            isDone
                                ? "text-sloth-muted line-through decoration-1"
                                : "text-sloth-ink"
                        }`}
                    >
                        {task.title}
                    </h1>
                    <div className="relative shrink-0">
                        <button
                            aria-expanded={menuOpen}
                            aria-label="Mais ações"
                            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-full text-lg text-sloth-muted transition hover:bg-sloth-beige hover:text-sloth-ink"
                            onClick={() => {
                                setMenuOpen((open) => !open);
                                setConfirmingDelete(false);
                            }}
                            type="button"
                        >
                            <span aria-hidden="true">⋯</span>
                        </button>
                        {menuOpen ? (
                            <div
                                className="absolute top-full right-0 z-30 mt-1 w-64 rounded-2xl border border-sloth-border bg-sloth-card p-1.5 shadow-soft"
                                onKeyDown={(event) => {
                                    if (event.key === "Escape") {
                                        setMenuOpen(false);
                                    }
                                }}
                            >
                                {confirmingDelete ? (
                                    <div className="p-2">
                                        <p className="text-sm font-semibold text-sloth-ink">
                                            Excluir de vez?
                                        </p>
                                        <p className="mt-1 text-xs leading-5 text-sloth-muted">
                                            Passos, lembretes e anexos vão
                                            junto. Não dá para desfazer.
                                        </p>
                                        <div className="mt-3 flex justify-end gap-1">
                                            <button
                                                className="min-h-9 cursor-pointer rounded-lg px-3 text-sm font-medium text-sloth-muted transition hover:bg-sloth-beige/60"
                                                onClick={() =>
                                                    setConfirmingDelete(false)
                                                }
                                                type="button"
                                            >
                                                Voltar
                                            </button>
                                            <button
                                                className="min-h-9 cursor-pointer rounded-lg bg-sloth-terracotta px-3 text-sm font-semibold text-white transition hover:brightness-95 disabled:cursor-wait disabled:opacity-60"
                                                disabled={pending}
                                                onClick={remove}
                                                type="button"
                                            >
                                                Excluir tarefa
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        {status !== "archived" ? (
                                            <button
                                                className={`${menuItemClasses} text-sloth-ink`}
                                                onClick={archive}
                                                type="button"
                                            >
                                                Arquivar
                                            </button>
                                        ) : null}
                                        <button
                                            className={`${menuItemClasses} text-sloth-terracotta`}
                                            onClick={() =>
                                                setConfirmingDelete(true)
                                            }
                                            type="button"
                                        >
                                            Excluir…
                                        </button>
                                    </>
                                )}
                            </div>
                        ) : null}
                    </div>
                </div>

                {/* <div>, não <p>: o ChipSelect tem <div> dentro. */}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm sm:pl-9">
                    <ChipSelect
                        label="Status da tarefa"
                        onChange={changeStatus}
                        options={statusOptions}
                        triggerClassName="bg-sloth-beige/70 px-2 text-sloth-ink"
                        value={status}
                    />
                    {categories.length > 0 ? (
                        <ChipSelect
                            label="Categoria"
                            onChange={(categoryId) =>
                                saveFields({ categoryId })
                            }
                            options={categoryOptions}
                            triggerClassName="bg-sloth-beige px-2 font-medium text-sloth-forest"
                            value={fields.categoryId}
                        />
                    ) : null}
                    <ChipSelect
                        label="Prioridade"
                        onChange={(priority) => saveFields({ priority })}
                        options={priorityOptions}
                        triggerClassName="bg-sloth-beige/70 px-2 text-sloth-ink"
                        value={fields.priority}
                    />
                    <span className={chipClasses}>
                        {task.dueDate
                            ? `Prazo ${formatDay(task.dueDate)}${
                                  task.dueTime
                                      ? ` às ${task.dueTime.slice(0, 5)}`
                                      : ""
                              }`
                            : task.startDate
                              ? "Sem prazo"
                              : "Sem pressa"}
                    </span>
                    {fields.startDate || editingStart ? (
                        <label className={`${chipClasses} gap-1`}>
                            Início
                            <input
                                aria-label="Data de início"
                                autoFocus={editingStart}
                                className="min-h-5 cursor-pointer rounded bg-transparent text-sm text-sloth-ink outline-none focus:ring-2 focus:ring-sloth-moss/30"
                                defaultValue={fields.startDate ?? ""}
                                key={fields.startDate ?? ""}
                                onBlur={(event) => {
                                    const next = event.target.value || null;
                                    setEditingStart(false);

                                    if (next !== fields.startDate) {
                                        saveFields({ startDate: next });
                                    }
                                }}
                                title={
                                    fields.startDate
                                        ? `Começa em ${formatDay(fields.startDate)}`
                                        : "Sem data de início"
                                }
                                type="date"
                            />
                        </label>
                    ) : (
                        <button
                            className={`${chipClasses} cursor-pointer text-sloth-muted transition hover:bg-sloth-beige hover:text-sloth-forest`}
                            onClick={() => setEditingStart(true)}
                            type="button"
                        >
                            + Início
                        </button>
                    )}
                    {task.estimatedMinutes !== null ? (
                        <span className={chipClasses}>
                            {formatEstimatedMinutes(task.estimatedMinutes)}
                        </span>
                    ) : null}
                </div>
            </header>

            <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-start">
                <div className="grid gap-3">
                    <div className={panelClasses}>
                        <TaskNote
                            disabled={false}
                            onSave={(description) =>
                                saveFields({ description })
                            }
                            value={fields.description}
                        />
                    </div>
                    <div className={panelClasses}>
                        <TaskSteps initialSteps={subtasks} task={task} />
                    </div>
                </div>
                <div className="grid gap-3">
                    <TaskReminders reminders={reminders} taskId={task.id} />
                    <TaskAttachments
                        attachments={attachments}
                        taskId={task.id}
                    />
                    {status !== "done" && status !== "archived" ? (
                        <details className="group/priority rounded-2xl border border-dashed border-sloth-border/50 bg-sloth-cream/35 p-3.5 text-xs">
                            <summary className="flex cursor-pointer list-none items-center justify-between font-medium text-sloth-muted transition select-none hover:text-sloth-forest">
                                <span>
                                    Prioridade calculada:{" "}
                                    <strong className="font-semibold text-sloth-ink">
                                        {priority.score} pts
                                    </strong>
                                </span>
                                <span
                                    aria-hidden="true"
                                    className="text-[10px] text-sloth-muted/70 transition-transform group-open/priority:rotate-180"
                                >
                                    ▼
                                </span>
                            </summary>
                            <ul className="mt-2.5 space-y-1.5 leading-relaxed text-sloth-muted">
                                {priority.reasons.map((reason, index) => (
                                    <li
                                        className="flex items-center justify-between gap-4 border-b border-sloth-border/20 pb-1 last:border-0 last:pb-0"
                                        key={index}
                                    >
                                        <span>{reason.description}</span>
                                        <span
                                            className={`shrink-0 font-semibold ${
                                                reason.points >= 0
                                                    ? "text-sloth-leaf"
                                                    : "text-sloth-terracotta"
                                            }`}
                                        >
                                            {reason.points >= 0
                                                ? `+${reason.points}`
                                                : reason.points}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </details>
                    ) : null}
                    <p className="px-1 text-xs text-sloth-muted">
                        Criada em{" "}
                        {new Intl.DateTimeFormat("pt-BR", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            timeZone: "America/Sao_Paulo",
                        }).format(new Date(task.createdAt))}
                    </p>
                </div>
            </div>
        </>
    );
}
