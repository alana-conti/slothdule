"use client";

import { useEffect, useRef, useState } from "react";
import type { ClipboardEvent, FormEvent, KeyboardEvent } from "react";

import { ChipSelect } from "@/components/ui/chip-select";
import {
    parseQuickText,
    shiftDateKey,
    type CategoryHint,
} from "@/features/tasks/quick-parse";
import { priorityOptions } from "@/features/tasks/task-field-editor";
import { getTodayDateKey } from "@/features/tasks/today";
import type { Category, TaskPriority, WorkContext } from "@/types/tasks";

type NewTaskFormProps = {
    /** `null` enquanto as categorias carregam. */
    categories: Category[] | null;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
    pending: boolean;
};

type DueChoice = "today" | "tomorrow" | "none" | "custom";
type Step = { id: number; title: string };

const chip =
    "min-h-8 border border-sloth-border bg-sloth-beige px-3 text-sm font-medium text-sloth-forest";
const extraField =
    "min-h-9 w-full rounded-xl border border-sloth-border bg-sloth-card px-3 text-sm outline-none focus:border-sloth-moss focus:ring-3 focus:ring-sloth-moss/15";
const extraLabel = "mb-1 block text-xs font-medium text-sloth-muted";

const contextOptions: { label: string; value: WorkContext }[] = [
    { label: "Pessoal", value: "personal" },
    { label: "Trabalho interno", value: "internal_work" },
    { label: "Trabalho para cliente", value: "client_work" },
];

function resolveCategoryId(categories: Category[] | null, hint: CategoryHint) {
    if (!categories) {
        return "";
    }

    const match = hint
        ? categories.find(
              (c) => c.slug === hint || c.name.toLowerCase().includes(hint),
          )
        : undefined;
    const work = categories.find(
        (c) => c.slug === "trabalho" || c.name.toLowerCase() === "trabalho",
    );

    return (match ?? work ?? categories[0])?.id ?? "";
}

let nextStepId = 0;

/**
 * Nova tarefa num formulário só: o texto livre preenche prazo, prioridade e
 * categoria (chips editáveis); observações e passos são opcionais e ficam
 * pequenos até serem usados.
 */
export function NewTaskForm({ categories, onSubmit, pending }: NewTaskFormProps) {
    const formRef = useRef<HTMLFormElement>(null);
    const dateRef = useRef<HTMLInputElement>(null);
    // Enter antes das categorias chegarem: envia assim que carregarem.
    const submitWhenLoadedRef = useRef(false);
    const focusStepRef = useRef<number | null>(null);

    const [text, setText] = useState("");
    // A escolha manual vence a leitura do texto, mesmo se o texto mudar depois.
    const [dueOverride, setDueOverride] = useState<string | null>(null);
    const [pickDate, setPickDate] = useState(false);
    const [priorityOverride, setPriorityOverride] = useState<TaskPriority | null>(null);
    const [categoryOverride, setCategoryOverride] = useState<string | null>(null);
    const [workContext, setWorkContext] = useState<WorkContext>("personal");
    const [showMore, setShowMore] = useState(false);
    const [steps, setSteps] = useState<Step[]>([]);

    const today = getTodayDateKey();
    const tomorrow = shiftDateKey(today, 1);
    const parsed = parseQuickText(text, today);
    const dueDate = dueOverride ?? parsed.dueDate;
    const priority = priorityOverride ?? parsed.priority;
    const categoryId = categoryOverride ?? resolveCategoryId(categories, parsed.categoryHint);

    const dueChoice: DueChoice = pickDate
        ? "custom"
        : dueDate === today
          ? "today"
          : dueDate === tomorrow
            ? "tomorrow"
            : dueDate === ""
              ? "none"
              : "custom";

    useEffect(() => {
        if (categories && submitWhenLoadedRef.current) {
            submitWhenLoadedRef.current = false;
            formRef.current?.requestSubmit();
        }
    }, [categories]);

    useEffect(() => {
        if (focusStepRef.current !== null) {
            document.getElementById(`new-step-${focusStepRef.current}`)?.focus();
            focusStepRef.current = null;
        }
    }, [steps]);

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        if (!categories) {
            event.preventDefault();
            submitWhenLoadedRef.current = true;
            return;
        }

        onSubmit(event);
    }

    function chooseDue(choice: DueChoice) {
        setPickDate(choice === "custom");

        if (choice === "custom") {
            requestAnimationFrame(() => {
                try {
                    dateRef.current?.showPicker();
                } catch {
                    // Sem suporte ou sem gesto do usuário: o campo de data já está visível.
                }
            });
            return;
        }

        setDueOverride(choice === "today" ? today : choice === "tomorrow" ? tomorrow : "");
    }

    function insertSteps(afterIndex: number, titles: string[]) {
        const added = titles.map((title) => ({ id: ++nextStepId, title }));
        focusStepRef.current = added[added.length - 1].id;
        setSteps((current) => [
            ...current.slice(0, afterIndex + 1),
            ...added,
            ...current.slice(afterIndex + 1),
        ]);
    }

    function removeStep(index: number) {
        const previous = steps[index - 1];
        focusStepRef.current = previous ? previous.id : null;
        setSteps((current) => current.filter((_, i) => i !== index));

        if (!previous) {
            document.getElementById("new-step-add")?.focus();
        }
    }

    function handleStepKeyDown(event: KeyboardEvent<HTMLInputElement>, index: number) {
        if (event.nativeEvent.isComposing) {
            return;
        }

        if (event.key === "Enter") {
            event.preventDefault();
            insertSteps(index, [""]);
        } else if (event.key === "Backspace" && !steps[index].title) {
            event.preventDefault();
            removeStep(index);
        }
    }

    // Colar uma lista vira um passo por linha.
    function handleStepPaste(event: ClipboardEvent<HTMLInputElement>, index: number) {
        const lines = event.clipboardData
            .getData("text")
            .split(/\r?\n/)
            .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
            .filter(Boolean);

        if (lines.length < 2) {
            return;
        }

        event.preventDefault();
        const [first, ...rest] = lines;
        setSteps((current) =>
            current.map((step, i) =>
                i === index ? { ...step, title: step.title + first } : step,
            ),
        );
        insertSteps(index, rest);
    }

    return (
        <form className="mt-2" onSubmit={handleSubmit} ref={formRef}>
            <input name="title" type="hidden" value={parsed.title} />
            <input name="categoryId" type="hidden" value={categoryId} />
            <input name="priority" type="hidden" value={priority} />
            <input name="dueDate" type="hidden" value={dueDate} />
            <input name="status" type="hidden" value="todo" />
            <input name="workContext" type="hidden" value={workContext} />

            <label className="sr-only" htmlFor="new-task-text">
                Título
            </label>
            <input
                autoComplete="off"
                autoFocus
                className="w-full bg-transparent text-xl font-semibold text-sloth-ink outline-none placeholder:font-medium placeholder:text-sloth-muted/70 sm:text-2xl"
                id="new-task-text"
                maxLength={500}
                onChange={(event) => setText(event.target.value)}
                placeholder="O que precisa sair da cabeça?"
                required
                value={text}
            />
            {parsed.matched.length > 0 ? (
                <p className="mt-1 text-xs text-sloth-muted" aria-live="polite">
                    Entendi {parsed.matched.map((word) => `“${word}”`).join(" e ")}. Fica
                    como “{parsed.title}”.
                </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <ChipSelect<DueChoice>
                    label="Prazo"
                    onChange={chooseDue}
                    options={[
                        { label: "Hoje", value: "today" },
                        { label: "Amanhã", value: "tomorrow" },
                        { label: "Sem data", value: "none" },
                        { label: "Outra data", value: "custom" },
                    ]}
                    triggerClassName={chip}
                    value={dueChoice}
                />
                {dueChoice === "custom" ? (
                    <input
                        aria-label="Data do prazo"
                        className="min-h-8 rounded-full border border-sloth-border bg-sloth-card px-3 text-sm outline-none focus:border-sloth-moss"
                        onChange={(event) => setDueOverride(event.target.value)}
                        ref={dateRef}
                        type="date"
                        value={dueDate}
                    />
                ) : null}
                <ChipSelect<TaskPriority>
                    label="Prioridade"
                    onChange={setPriorityOverride}
                    options={priorityOptions}
                    triggerClassName={chip}
                    value={priority}
                />
                {categories ? (
                    <ChipSelect
                        label="Categoria"
                        onChange={setCategoryOverride}
                        options={categories.map((c) => ({ label: c.name, value: c.id }))}
                        triggerClassName={chip}
                        value={categoryId}
                    />
                ) : (
                    <span className={`inline-flex items-center rounded-full opacity-60 ${chip}`}>
                        Carregando categorias…
                    </span>
                )}
                <button
                    aria-controls="new-task-more"
                    aria-expanded={showMore}
                    className="inline-flex min-h-8 cursor-pointer items-center rounded-full border border-dashed border-sloth-border px-3 text-sm text-sloth-muted transition hover:border-sloth-moss hover:text-sloth-forest"
                    onClick={() => setShowMore((open) => !open)}
                    type="button"
                >
                    {showMore ? "Menos detalhes" : "+ Horário, início, estimativa"}
                </button>
            </div>

            {/* `hidden` em vez de desmontar: o que foi preenchido não se perde. */}
            <div
                className="mt-3 grid grid-cols-2 gap-3"
                hidden={!showMore}
                id="new-task-more"
            >
                <div>
                    <label className={extraLabel} htmlFor="new-task-time">
                        Horário
                    </label>
                    <input className={extraField} id="new-task-time" name="dueTime" type="time" />
                </div>
                <div>
                    <label className={extraLabel} htmlFor="new-task-start">
                        Início
                    </label>
                    <input className={extraField} id="new-task-start" name="startDate" type="date" />
                </div>
                <div>
                    <label className={extraLabel} htmlFor="new-task-estimate">
                        Estimativa (min)
                    </label>
                    <input
                        className={extraField}
                        id="new-task-estimate"
                        inputMode="numeric"
                        min="0"
                        name="estimatedMinutes"
                        step="1"
                        type="number"
                    />
                </div>
                <div>
                    <span className={extraLabel}>Contexto</span>
                    <ChipSelect<WorkContext>
                        label="Contexto"
                        onChange={setWorkContext}
                        options={contextOptions}
                        triggerClassName="min-h-9 border border-sloth-border px-3 text-sm"
                        value={workContext}
                    />
                </div>
            </div>

            <div className="mt-4 border-t border-sloth-border/60 pt-3">
                <label className="sr-only" htmlFor="new-task-notes">
                    Observações
                </label>
                <textarea
                    className="max-h-48 w-full resize-none bg-transparent text-sm leading-relaxed text-sloth-ink outline-none placeholder:text-sloth-muted/80"
                    id="new-task-notes"
                    name="description"
                    onInput={(event) => {
                        const area = event.currentTarget;
                        area.style.height = "auto";
                        area.style.height = `${area.scrollHeight}px`;
                    }}
                    placeholder="Observações (opcional)"
                    rows={1}
                />
            </div>

            <div className="mt-2 border-t border-sloth-border/60 pt-2">
                {steps.length > 0 ? (
                    <ul aria-label="Passos" className="mb-1">
                        {steps.map((step, index) => (
                            <li className="group flex items-center gap-3" key={step.id}>
                                <span
                                    aria-hidden="true"
                                    className="size-4 shrink-0 rounded-full border-[1.5px] border-sloth-border"
                                />
                                <input
                                    aria-label={`Passo ${index + 1}`}
                                    className="min-h-9 flex-1 bg-transparent text-sm text-sloth-ink outline-none placeholder:text-sloth-muted/70"
                                    id={`new-step-${step.id}`}
                                    maxLength={500}
                                    name="subtasks"
                                    onChange={(event) => {
                                        const title = event.target.value;
                                        setSteps((current) =>
                                            current.map((s) => (s.id === step.id ? { ...s, title } : s)),
                                        );
                                    }}
                                    onKeyDown={(event) => handleStepKeyDown(event, index)}
                                    onPaste={(event) => handleStepPaste(event, index)}
                                    placeholder="Próximo passo"
                                    value={step.title}
                                />
                                <button
                                    aria-label={`Remover passo ${index + 1}`}
                                    className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-sloth-muted opacity-60 transition group-focus-within:opacity-100 hover:bg-sloth-beige hover:opacity-100"
                                    onClick={() => removeStep(index)}
                                    type="button"
                                >
                                    <span aria-hidden="true">×</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}
                <button
                    className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium text-sloth-forest transition hover:text-sloth-moss"
                    id="new-step-add"
                    onClick={() => insertSteps(steps.length - 1, [""])}
                    type="button"
                >
                    <span aria-hidden="true">+</span> Adicionar um passo
                </button>
            </div>

            <div className="mt-5 flex justify-end">
                <button
                    className="min-h-11 cursor-pointer rounded-2xl bg-sloth-moss px-6 font-semibold text-white transition hover:bg-sloth-forest disabled:cursor-wait disabled:opacity-60"
                    disabled={pending}
                    type="submit"
                >
                    {pending ? "Criando…" : "Criar tarefa"}
                </button>
            </div>
        </form>
    );
}
