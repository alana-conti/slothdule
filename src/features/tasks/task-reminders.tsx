"use client";

import { useOptimistic, useState, useTransition } from "react";
import type { FormEvent } from "react";

import { useToast } from "@/components/sloth/toast";
import {
    removeReminderAction,
    saveReminderAction,
} from "@/features/tasks/reminder-actions";
import type { ReminderDraft } from "@/features/tasks/reminder-actions";
import {
    reminderChannels,
    reminderHorizons,
    type Reminder,
    type ReminderChannel,
    type ReminderHorizon,
} from "@/types/tasks";

const channelLabels: Record<ReminderChannel, string> = {
    push: "Push",
    app: "No app",
    telegram: "Telegram",
    whatsapp: "WhatsApp",
};

const horizonLabels: Record<ReminderHorizon, string> = {
    short: "15 min antes",
    medium: "1h antes",
    long: "1 dia antes",
};

const TIME_ZONE = "America/Sao_Paulo";
const TEMP_PREFIX = "novo-";

export const panelClasses =
    "rounded-card border border-sloth-border bg-sloth-card p-4 shadow-soft sm:p-5";
export const panelLabel =
    "text-xs font-semibold tracking-[0.14em] text-sloth-moss uppercase";
export const addButtonClasses =
    "inline-flex min-h-9 cursor-pointer items-center rounded-lg px-2 text-sm font-medium text-sloth-forest transition hover:bg-sloth-beige/60";
export const removeButtonClasses =
    "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-sloth-muted transition hover:bg-sloth-terracotta/10 hover:text-sloth-terracotta disabled:cursor-wait";
export const fieldClasses =
    "min-h-9 w-full rounded-lg border border-sloth-border bg-sloth-card px-2.5 text-sm outline-none focus:border-sloth-moss focus:ring-3 focus:ring-sloth-moss/15";
export const saveButtonClasses =
    "min-h-9 cursor-pointer rounded-lg bg-sloth-moss px-4 text-sm font-semibold text-white transition hover:bg-sloth-forest";
export const cancelButtonClasses =
    "min-h-9 cursor-pointer rounded-lg px-3 text-sm font-medium text-sloth-muted transition hover:bg-sloth-beige/60";

type Change =
    { type: "save"; reminder: Reminder } | { type: "remove"; id: string };

function applyChange(items: Reminder[], change: Change) {
    if (change.type === "remove") {
        return items.filter((item) => item.id !== change.id);
    }

    const exists = items.some((item) => item.id === change.reminder.id);

    return exists
        ? items.map((item) =>
              item.id === change.reminder.id ? change.reminder : item,
          )
        : [...items, change.reminder];
}

function formatWhen(iso: string) {
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TIME_ZONE,
    }).format(new Date(iso));
}

/** ISO → valor de `datetime-local` no fuso de São Paulo. */
function toLocalInput(iso: string) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
            timeZone: TIME_ZONE,
        })
            .formatToParts(new Date(iso))
            .map((part) => [part.type, part.value]),
    );

    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function ReminderForm({
    initial,
    onCancel,
    onSubmit,
}: {
    initial?: Reminder;
    onCancel: () => void;
    onSubmit: (draft: ReminderDraft) => void;
}) {
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const data = new FormData(event.currentTarget);

        onSubmit({
            title: String(data.get("title") ?? ""),
            remindAt: String(data.get("remindAt") ?? ""),
            channel: String(data.get("channel")) as ReminderChannel,
            horizon: String(data.get("horizon")) as ReminderHorizon,
        });
    }

    return (
        <form
            className="mt-2 grid gap-2 rounded-xl bg-sloth-beige/35 p-3 sm:grid-cols-2"
            onKeyDown={(event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    onCancel();
                }
            }}
            onSubmit={handleSubmit}
        >
            <input
                aria-label="Sobre o que avisar"
                autoFocus
                className={`${fieldClasses} sm:col-span-2`}
                defaultValue={initial?.title ?? ""}
                maxLength={200}
                name="title"
                placeholder="Sobre o que avisar"
            />
            <input
                aria-label="Data e hora do lembrete"
                className={`${fieldClasses} sm:col-span-2`}
                defaultValue={initial ? toLocalInput(initial.remindAt) : ""}
                name="remindAt"
                required
                type="datetime-local"
            />
            <select
                aria-label="Canal"
                className={fieldClasses}
                defaultValue={initial?.channel ?? "push"}
                name="channel"
            >
                {reminderChannels.map((channel) => (
                    <option key={channel} value={channel}>
                        {channelLabels[channel]}
                    </option>
                ))}
            </select>
            <select
                aria-label="Antecedência"
                className={fieldClasses}
                defaultValue={initial?.horizon ?? "short"}
                name="horizon"
            >
                {reminderHorizons.map((horizon) => (
                    <option key={horizon} value={horizon}>
                        {horizonLabels[horizon]}
                    </option>
                ))}
            </select>
            <div className="flex justify-end gap-1 sm:col-span-2">
                <button
                    className={cancelButtonClasses}
                    onClick={onCancel}
                    type="button"
                >
                    Cancelar
                </button>
                <button className={saveButtonClasses} type="submit">
                    {initial ? "Salvar" : "Agendar"}
                </button>
            </div>
        </form>
    );
}

/** Lembretes da tarefa: lista curta, formulário só ao clicar, tudo na hora. */
export function TaskReminders({
    reminders,
    taskId,
}: {
    reminders: Reminder[];
    taskId: string;
}) {
    const { toast } = useToast();
    const [items, change] = useOptimistic(reminders, applyChange);
    const [, startTransition] = useTransition();
    // "new" abre o formulário de criação; um id abre a edição daquele lembrete.
    const [editing, setEditing] = useState<string | null>(null);

    const sorted = [...items].sort(
        (a, b) => Date.parse(a.remindAt) - Date.parse(b.remindAt),
    );

    function run(
        optimistic: Change,
        call: () => Promise<{ ok: true } | { ok: false; error: string }>,
        errorTitle: string,
    ) {
        setEditing(null);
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

    function save(draft: ReminderDraft, current?: Reminder) {
        const remindAt = new Date(draft.remindAt);

        if (Number.isNaN(remindAt.getTime())) {
            return;
        }

        const now = new Date().toISOString();
        const reminder: Reminder = {
            id: current?.id ?? `${TEMP_PREFIX}${crypto.randomUUID()}`,
            userId: current?.userId ?? "",
            taskId,
            title: draft.title.trim() || "Lembrete de tarefa",
            remindAt: remindAt.toISOString(),
            channel: draft.channel,
            horizon: draft.horizon,
            isSent: false,
            createdAt: current?.createdAt ?? now,
            updatedAt: now,
        };

        run(
            { type: "save", reminder },
            () => saveReminderAction(taskId, draft, current?.id),
            current
                ? "Não foi possível atualizar o lembrete"
                : "Não foi possível agendar o lembrete",
        );
    }

    function remove(reminder: Reminder) {
        run(
            { type: "remove", id: reminder.id },
            () => removeReminderAction(taskId, reminder.id),
            "Não foi possível remover o lembrete",
        );
    }

    return (
        <section aria-label="Lembretes" className={panelClasses}>
            <div className="flex items-center justify-between gap-3">
                <h2 className={panelLabel}>Lembretes</h2>
                <button
                    className={`${addButtonClasses} -my-1.5 -mr-2`}
                    onClick={() => setEditing("new")}
                    type="button"
                >
                    + Novo lembrete
                </button>
            </div>

            {editing === "new" ? (
                <ReminderForm
                    onCancel={() => setEditing(null)}
                    onSubmit={(draft) => save(draft)}
                />
            ) : null}

            {sorted.length === 0 && editing !== "new" ? (
                <p className="mt-2 text-sm text-sloth-muted">
                    Nenhum lembrete. Quer um empurrãozinho na hora certa?
                </p>
            ) : (
                <ul className="mt-1 divide-y divide-sloth-border/50">
                    {sorted.map((reminder) =>
                        editing === reminder.id ? (
                            <li key={reminder.id}>
                                <ReminderForm
                                    initial={reminder}
                                    onCancel={() => setEditing(null)}
                                    onSubmit={(draft) => save(draft, reminder)}
                                />
                            </li>
                        ) : (
                            <li
                                className="flex items-center gap-2 py-1.5"
                                key={reminder.id}
                            >
                                <button
                                    aria-label={`Editar lembrete: ${reminder.title}`}
                                    className="-mx-1 min-w-0 flex-1 cursor-pointer rounded-lg px-1 py-0.5 text-left transition hover:bg-sloth-beige/50 disabled:cursor-wait"
                                    disabled={reminder.id.startsWith(
                                        TEMP_PREFIX,
                                    )}
                                    onClick={() => setEditing(reminder.id)}
                                    type="button"
                                >
                                    <span
                                        className={`block text-sm font-medium ${
                                            reminder.isSent
                                                ? "text-sloth-muted"
                                                : "text-sloth-ink"
                                        }`}
                                    >
                                        {formatWhen(reminder.remindAt)}
                                        {reminder.isSent ? " · enviado" : ""}
                                    </span>
                                    <span className="block truncate text-xs text-sloth-muted">
                                        {reminder.title} ·{" "}
                                        {channelLabels[reminder.channel]} ·{" "}
                                        {horizonLabels[reminder.horizon]}
                                    </span>
                                </button>
                                <button
                                    aria-label={`Remover lembrete: ${reminder.title}`}
                                    className={removeButtonClasses}
                                    disabled={reminder.id.startsWith(
                                        TEMP_PREFIX,
                                    )}
                                    onClick={() => remove(reminder)}
                                    type="button"
                                >
                                    <span aria-hidden="true">×</span>
                                </button>
                            </li>
                        ),
                    )}
                </ul>
            )}
        </section>
    );
}
