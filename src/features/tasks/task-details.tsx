"use client";

import {
    useEffect,
    useId,
    useOptimistic,
    useState,
    useTransition,
} from "react";
import type { KeyboardEvent, ReactNode } from "react";

import { useToast } from "@/components/sloth/toast";
import type { TaskFieldsPatch } from "@/features/tasks/actions";
import {
    addSubtaskAction,
    loadTaskDetailsAction,
    removeSubtaskAction,
    renameSubtaskAction,
    setSubtaskDoneAction,
} from "@/features/tasks/subtask-actions";
import type { Attachment, Reminder, Subtask, Task } from "@/types/tasks";

type Details = {
    attachments: Attachment[];
    reminders: Reminder[];
    subtasks: Subtask[];
};

type StepChange =
    | { type: "add"; subtask: Subtask }
    | { type: "confirmAdd"; tempId: string; subtask: Subtask }
    | { type: "toggle"; id: string; isDone: boolean }
    | { type: "rename"; id: string; title: string }
    | { type: "remove"; id: string };

function applyStepChange(steps: Subtask[], change: StepChange): Subtask[] {
    switch (change.type) {
        case "add":
            return [...steps, change.subtask];
        case "confirmAdd":
            return [
                ...steps.filter((step) => step.id !== change.tempId),
                change.subtask,
            ];
        case "toggle":
            return steps.map((step) =>
                step.id === change.id
                    ? { ...step, isDone: change.isDone }
                    : step,
            );
        case "rename":
            return steps.map((step) =>
                step.id === change.id ? { ...step, title: change.title } : step,
            );
        case "remove":
            return steps.filter((step) => step.id !== change.id);
    }
}

type ActionResult = { ok: true } | { ok: false; error: string };

const TEMP_PREFIX = "novo-";

function formatDay(date: string) {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
    }).format(new Date(`${date}T00:00:00Z`));
}

function describeNextReminder(reminders: Reminder[]) {
    const now = Date.now();
    const upcoming = reminders
        .filter((item) => !item.isSent && Date.parse(item.remindAt) >= now)
        .sort((a, b) => Date.parse(a.remindAt) - Date.parse(b.remindAt));

    if (upcoming.length === 0) {
        return "Nenhum";
    }

    const next = new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    }).format(new Date(upcoming[0].remindAt));

    return upcoming.length > 1 ? `${next} (+${upcoming.length - 1})` : next;
}

function describeAttachments(attachments: Attachment[]) {
    const count = (type: Attachment["type"]) =>
        attachments.filter((item) => item.type === type).length;
    const parts = [
        [count("link"), "link", "links"],
        [count("file"), "arquivo", "arquivos"],
        [count("audio"), "áudio", "áudios"],
    ] as const;
    const text = parts
        .filter(([amount]) => amount > 0)
        .map(([amount, one, many]) => `${amount} ${amount === 1 ? one : many}`)
        .join(" · ");

    return text || "Nenhum";
}

const sectionLabel =
    "text-xs font-semibold tracking-[0.14em] text-sloth-moss uppercase";

type TaskDetailsProps = {
    /** Fica no fim da coluna de detalhes (ex.: prioridade calculada). */
    children?: ReactNode;
    disabled: boolean;
    fields: {
        description: string | null;
        startDate: string | null;
    };
    onCountsChange: (counts: { done: number; total: number }) => void;
    onSave: (patch: TaskFieldsPatch) => void;
    task: Task;
};

/**
 * O que aparece ao abrir o card: observações e passos à esquerda, o resto
 * das informações à direita. Tudo muda na hora; a API só confirma ou desfaz.
 */
export function TaskDetails({
    children,
    disabled,
    fields,
    onCountsChange,
    onSave,
    task,
}: TaskDetailsProps) {
    const { toast } = useToast();
    const [details, setDetails] = useState<Details | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [steps, changeSteps] = useOptimistic(
        details?.subtasks ?? [],
        applyStepChange,
    );
    const [, startTransition] = useTransition();
    const [editingNote, setEditingNote] = useState(false);
    const [renamingId, setRenamingId] = useState<string | null>(null);
    const [adding, setAdding] = useState(false);
    // Começa recolhido: abrir o card mostra primeiro observações e passos.
    const [moreOpen, setMoreOpen] = useState(false);
    const moreId = useId();

    useEffect(() => {
        let active = true;

        loadTaskDetailsAction(task.id)
            .then((result) => {
                if (!active) {
                    return;
                }

                if (result.ok) {
                    setDetails(result);
                    setLoadError(null);
                } else {
                    setLoadError(result.error);
                }
            })
            .catch(() => {
                if (active) {
                    setLoadError("Não foi possível carregar os detalhes.");
                }
            });

        return () => {
            active = false;
        };
    }, [task.id, attempt]);

    const doneCount = steps.filter((step) => step.isDone).length;
    const loaded = details !== null;

    useEffect(() => {
        if (loaded) {
            onCountsChange({ done: doneCount, total: steps.length });
        }
    }, [loaded, doneCount, steps.length, onCountsChange]);

    function runStep(
        optimistic: StepChange,
        call: () => Promise<ActionResult>,
        confirmed: (result: ActionResult) => StepChange,
        errorTitle: string,
    ) {
        startTransition(async () => {
            changeSteps(optimistic);

            let result: ActionResult;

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
                return;
            }

            setDetails((current) =>
                current
                    ? {
                          ...current,
                          subtasks: applyStepChange(
                              current.subtasks,
                              confirmed(result),
                          ),
                      }
                    : current,
            );
        });
    }

    function toggleStep(step: Subtask) {
        const change: StepChange = {
            type: "toggle",
            id: step.id,
            isDone: !step.isDone,
        };

        runStep(
            change,
            () => setSubtaskDoneAction(task.id, step.id, !step.isDone),
            () => change,
            "Não foi possível marcar o passo",
        );
    }

    function renameStep(step: Subtask, rawTitle: string) {
        setRenamingId(null);
        const title = rawTitle.trim();

        if (!title || title === step.title) {
            return;
        }

        const change: StepChange = { type: "rename", id: step.id, title };
        runStep(
            change,
            () => renameSubtaskAction(task.id, step.id, title),
            () => change,
            "Não foi possível renomear o passo",
        );
    }

    function removeStep(step: Subtask) {
        const change: StepChange = { type: "remove", id: step.id };
        runStep(
            change,
            () => removeSubtaskAction(task.id, step.id),
            () => change,
            "Não foi possível remover o passo",
        );
    }

    function addStep(rawTitle: string) {
        const title = rawTitle.trim();

        if (!title) {
            return;
        }

        const tempId = `${TEMP_PREFIX}${crypto.randomUUID()}`;
        const now = new Date().toISOString();
        const draft: Subtask = {
            id: tempId,
            userId: task.userId,
            taskId: task.id,
            title,
            isDone: false,
            position: steps.length,
            createdAt: now,
            updatedAt: now,
        };
        let created: Subtask | null = null;

        runStep(
            { type: "add", subtask: draft },
            async () => {
                const result = await addSubtaskAction(task.id, title);

                if (result.ok) {
                    created = result.subtask;
                }

                return result;
            },
            () => ({
                type: "confirmAdd",
                tempId,
                subtask: created ?? draft,
            }),
            "Não foi possível adicionar o passo",
        );
    }

    function handleAddKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === "Enter") {
            event.preventDefault();
            addStep(event.currentTarget.value);
            // Fica aberto para o próximo passo.
            event.currentTarget.value = "";
        } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            setAdding(false);
        }
    }

    function finishNote(value: string, save: boolean) {
        setEditingNote(false);
        const next = value.trim();

        if (save && next !== (fields.description ?? "")) {
            onSave({ description: next || null });
        }
    }

    function saveStartDate(value: string) {
        const next = value || null;

        if (next !== fields.startDate) {
            onSave({ startDate: next });
        }
    }

    return (
        <div
            className={`grid gap-5 ${
                moreOpen
                    ? "sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] sm:gap-7"
                    : ""
            }`}
        >
            <div className="min-w-0">
                <section aria-label="Observações">
                    <p className={sectionLabel}>Observações</p>
                    {editingNote ? (
                        <textarea
                            aria-label="Observações"
                            autoFocus
                            className="mt-2 min-h-20 w-full resize-none rounded-xl border border-sloth-moss bg-sloth-card px-3 py-2 text-sm leading-6 outline-none focus:ring-3 focus:ring-sloth-moss/15"
                            defaultValue={fields.description ?? ""}
                            onBlur={(event) =>
                                finishNote(event.target.value, true)
                            }
                            onFocus={(event) => {
                                const end = event.target.value.length;
                                event.target.setSelectionRange(end, end);
                                event.target.style.height = `${event.target.scrollHeight}px`;
                            }}
                            onInput={(event) => {
                                const area = event.currentTarget;
                                area.style.height = "auto";
                                area.style.height = `${area.scrollHeight}px`;
                            }}
                            onKeyDown={(event) => {
                                if (event.key === "Escape") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    finishNote("", false);
                                } else if (
                                    event.key === "Enter" &&
                                    (event.metaKey || event.ctrlKey)
                                ) {
                                    event.preventDefault();
                                    finishNote(event.currentTarget.value, true);
                                }
                            }}
                            placeholder="Links, combinados, o que lembrar…"
                        />
                    ) : fields.description ? (
                        <button
                            aria-label="Editar observações"
                            className="-mx-2 mt-1 block w-[calc(100%+1rem)] cursor-text rounded-xl px-2 py-1.5 text-left text-sm leading-6 whitespace-pre-line text-sloth-ink/85 transition hover:bg-sloth-beige/60 disabled:cursor-wait"
                            disabled={disabled}
                            onClick={() => setEditingNote(true)}
                            title="Clique para editar"
                            type="button"
                        >
                            {fields.description}
                        </button>
                    ) : (
                        <button
                            className="mt-2 inline-flex min-h-9 cursor-pointer items-center rounded-xl border border-dashed border-sloth-border px-3 text-sm text-sloth-muted transition hover:border-sloth-moss hover:text-sloth-forest disabled:cursor-wait"
                            disabled={disabled}
                            onClick={() => setEditingNote(true)}
                            type="button"
                        >
                            + Adicionar observação
                        </button>
                    )}
                </section>

                <section aria-label="Passos" className="mt-5">
                    <div className="flex items-baseline justify-between gap-3">
                        <p className={sectionLabel}>Passos</p>
                        {loaded && steps.length > 0 ? (
                            <p
                                aria-live="polite"
                                className="text-xs text-sloth-muted"
                            >
                                {doneCount} de {steps.length} feitos
                            </p>
                        ) : null}
                    </div>

                    {loaded && steps.length > 0 ? (
                        <div
                            aria-hidden="true"
                            className="mt-2 h-1 overflow-hidden rounded-full bg-sloth-beige"
                        >
                            <div
                                className="h-full rounded-full bg-sloth-leaf transition-[width]"
                                style={{
                                    width: `${(doneCount / steps.length) * 100}%`,
                                }}
                            />
                        </div>
                    ) : null}

                    {loadError ? (
                        <p className="mt-2 text-sm text-sloth-ink" role="alert">
                            {loadError}{" "}
                            <button
                                className="cursor-pointer font-semibold text-sloth-forest underline underline-offset-2"
                                onClick={() => {
                                    setLoadError(null);
                                    setAttempt((current) => current + 1);
                                }}
                                type="button"
                            >
                                Tentar de novo
                            </button>
                        </p>
                    ) : !loaded ? (
                        <p className="mt-2 text-sm text-sloth-muted">
                            Carregando…
                        </p>
                    ) : (
                        <>
                            <ul className="mt-2 grid gap-0.5">
                                {steps.map((step) => (
                                    <li
                                        className="group/step flex min-h-9 items-center gap-2.5 rounded-lg px-1 hover:bg-sloth-beige/50"
                                        key={step.id}
                                    >
                                        <input
                                            aria-label={step.title}
                                            checked={step.isDone}
                                            className="size-4 shrink-0 cursor-pointer accent-sloth-leaf disabled:cursor-wait"
                                            disabled={step.id.startsWith(
                                                TEMP_PREFIX,
                                            )}
                                            onChange={() => toggleStep(step)}
                                            type="checkbox"
                                        />
                                        {renamingId === step.id ? (
                                            <input
                                                aria-label={`Renomear passo: ${step.title}`}
                                                autoFocus
                                                className="min-w-0 flex-1 rounded-lg border border-sloth-moss bg-sloth-card px-2 py-0.5 text-sm outline-none focus:ring-3 focus:ring-sloth-moss/15"
                                                defaultValue={step.title}
                                                maxLength={500}
                                                onBlur={(event) =>
                                                    renameStep(
                                                        step,
                                                        event.target.value,
                                                    )
                                                }
                                                onKeyDown={(event) => {
                                                    if (event.key === "Enter") {
                                                        event.preventDefault();
                                                        event.currentTarget.blur();
                                                    } else if (
                                                        event.key === "Escape"
                                                    ) {
                                                        event.preventDefault();
                                                        event.stopPropagation();
                                                        setRenamingId(null);
                                                    }
                                                }}
                                            />
                                        ) : (
                                            <button
                                                className={`min-w-0 flex-1 cursor-text truncate py-1 text-left text-sm ${
                                                    step.isDone
                                                        ? "text-sloth-muted line-through decoration-1"
                                                        : "text-sloth-ink"
                                                }`}
                                                disabled={step.id.startsWith(
                                                    TEMP_PREFIX,
                                                )}
                                                onClick={() =>
                                                    setRenamingId(step.id)
                                                }
                                                title="Clique para renomear"
                                                type="button"
                                            >
                                                {step.title}
                                            </button>
                                        )}
                                        <button
                                            aria-label={`Remover passo: ${step.title}`}
                                            className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-sloth-muted transition hover:bg-sloth-terracotta/10 hover:text-sloth-terracotta focus-visible:opacity-100 sm:opacity-0 sm:group-hover/step:opacity-100"
                                            disabled={step.id.startsWith(
                                                TEMP_PREFIX,
                                            )}
                                            onClick={() => removeStep(step)}
                                            type="button"
                                        >
                                            <span aria-hidden="true">×</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>

                            {adding ? (
                                <input
                                    aria-label="Novo passo"
                                    autoFocus
                                    className="mt-1 min-h-9 w-full rounded-lg border border-sloth-moss bg-sloth-card px-3 text-sm outline-none focus:ring-3 focus:ring-sloth-moss/15"
                                    maxLength={500}
                                    onBlur={(event) => {
                                        addStep(event.target.value);
                                        setAdding(false);
                                    }}
                                    onKeyDown={handleAddKeyDown}
                                    placeholder="Próximo passo"
                                />
                            ) : (
                                <button
                                    className="mt-1 inline-flex min-h-9 cursor-pointer items-center rounded-lg px-1 text-sm font-medium text-sloth-forest transition hover:bg-sloth-beige/60"
                                    onClick={() => setAdding(true)}
                                    type="button"
                                >
                                    + Adicionar um passo
                                </button>
                            )}
                        </>
                    )}
                </section>
            </div>

            <section
                aria-label="Mais informações"
                className={`min-w-0 ${
                    moreOpen
                        ? "sm:border-l sm:border-sloth-border/70 sm:pl-6"
                        : ""
                }`}
            >
                <button
                    aria-controls={moreId}
                    aria-expanded={moreOpen}
                    className={`${sectionLabel} -mx-1 inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-1 transition hover:text-sloth-forest`}
                    onClick={() => setMoreOpen((current) => !current)}
                    type="button"
                >
                    Detalhes
                    <span
                        aria-hidden="true"
                        className={`text-[10px] transition-transform ${
                            moreOpen ? "rotate-180" : ""
                        }`}
                    >
                        ▼
                    </span>
                    {moreOpen ? null : (
                        <span className="font-medium tracking-normal text-sloth-muted normal-case">
                            início, lembrete, anexos e prioridade
                        </span>
                    )}
                </button>
                <div hidden={!moreOpen} id={moreId}>
                    <dl className="mt-1 divide-y divide-sloth-border/50 text-sm">
                        <div className="flex min-h-10 items-center justify-between gap-3">
                            <dt className="text-sloth-muted">Início</dt>
                            <dd>
                                <input
                                    aria-label="Início"
                                    className="min-h-8 rounded-lg border border-transparent bg-transparent px-1.5 text-right text-sm text-sloth-ink outline-none hover:border-sloth-border focus:border-sloth-moss disabled:cursor-wait"
                                    defaultValue={fields.startDate ?? ""}
                                    disabled={disabled}
                                    key={fields.startDate ?? ""}
                                    onBlur={(event) =>
                                        saveStartDate(event.target.value)
                                    }
                                    title={
                                        fields.startDate
                                            ? `Começa em ${formatDay(fields.startDate)}`
                                            : "Sem data de início"
                                    }
                                    type="date"
                                />
                            </dd>
                        </div>
                        <div className="flex min-h-10 items-center justify-between gap-3">
                            <dt className="text-sloth-muted">Lembrete</dt>
                            <dd className="text-right text-sloth-ink">
                                {details
                                    ? describeNextReminder(details.reminders)
                                    : "…"}
                            </dd>
                        </div>
                        <div className="flex min-h-10 items-center justify-between gap-3">
                            <dt className="text-sloth-muted">Anexos</dt>
                            <dd className="text-right text-sloth-ink">
                                {details
                                    ? describeAttachments(details.attachments)
                                    : "…"}
                            </dd>
                        </div>
                    </dl>
                    {children}
                </div>
            </section>
        </div>
    );
}
