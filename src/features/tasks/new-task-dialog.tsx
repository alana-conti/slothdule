"use client";

import {
    useCallback,
    useEffect,
    useRef,
    useState,
    useTransition,
    type FormEvent,
} from "react";

import { useToast } from "@/components/sloth/toast";

import {
    OPEN_NEW_TASK_EVENT,
    PRELOAD_NEW_TASK_EVENT,
} from "@/features/tasks/new-task-events";
import { NewTaskForm } from "@/features/tasks/new-task-form";
import {
    createTaskAction,
    listCategoriesAction,
} from "@/features/tasks/actions";
import { isLetterShortcut } from "@/lib/keyboard";
import type { Category } from "@/types/tasks";

export function NewTaskDialog() {
    const dialogRef = useRef<HTMLDialogElement>(null);
    // Muda a cada abertura para o conteúdo começar sempre limpo.
    const [session, setSession] = useState(0);
    // As categorias só são buscadas quando o pop-up é usado (ou quando o botão
    // recebe hover/foco) e ficam em cache enquanto a página não for recarregada.
    const [categories, setCategories] = useState<Category[] | null>(null);
    const [loadFailed, setLoadFailed] = useState(false);
    const loadingRef = useRef(false);
    const { toast } = useToast();
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const errorRef = useRef<HTMLParagraphElement>(null);

    const loadCategories = useCallback(() => {
        if (categories || loadingRef.current) {
            return;
        }

        loadingRef.current = true;
        setLoadFailed(false);

        listCategoriesAction()
            .then(setCategories)
            .catch(() => setLoadFailed(true))
            .finally(() => {
                loadingRef.current = false;
            });
    }, [categories]);

    const openDialog = useCallback(() => {
        const dialog = dialogRef.current;

        if (!dialog || dialog.open) {
            return;
        }

        setSession((current) => current + 1);
        setError(null);
        dialog.showModal();
        loadCategories();
    }, [loadCategories]);

    const closeDialog = useCallback(() => {
        dialogRef.current?.close();
    }, []);

    // Controlamos o envio aqui (em vez de `action`) para não perder o que foi
    // digitado se der erro: o React limpa formulários ao fim de uma action.
    const handleSubmit = useCallback(
        (event: FormEvent<HTMLFormElement>) => {
            event.preventDefault();

            if (pending) {
                return;
            }

            const formData = new FormData(event.currentTarget);
            setError(null);

            startTransition(async () => {
                try {
                    const result = await createTaskAction(formData);

                    if (!result.ok) {
                        setError(result.error);
                        return;
                    }

                    closeDialog();
                    toast({
                        action: {
                            href: `/tasks/${result.taskId}`,
                            label: "Abrir tarefa",
                        },
                        description: `“${result.title}” entrou na sua lista. Uma coisa a menos para guardar na cabeça.`,
                        title: "Tarefa criada",
                    });
                } catch {
                    setError("Não foi possível criar a tarefa.");
                }
            });
        },
        [closeDialog, pending, toast],
    );

    useEffect(() => {
        errorRef.current?.scrollIntoView({ block: "nearest" });
    }, [error]);

    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (!isLetterShortcut(event, "n")) {
                return;
            }

            event.preventDefault();
            openDialog();
        }

        window.addEventListener("keydown", handleKeyDown);

        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [openDialog]);

    // Os botões do menu abrem o pop-up (e aquecem as categorias) por eventos.
    useEffect(() => {
        window.addEventListener(OPEN_NEW_TASK_EVENT, openDialog);
        window.addEventListener(PRELOAD_NEW_TASK_EVENT, loadCategories);

        return () => {
            window.removeEventListener(OPEN_NEW_TASK_EVENT, openDialog);
            window.removeEventListener(PRELOAD_NEW_TASK_EVENT, loadCategories);
        };
    }, [loadCategories, openDialog]);

    return (
        <>
            <dialog
                aria-labelledby="new-task-title"
                className="m-auto max-h-[90vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-sloth-border bg-sloth-card text-sloth-ink shadow-soft backdrop:bg-sloth-ink/40"
                id="nova-tarefa"
                onClick={(event) => {
                    // Clique no fundo escurecido (o próprio <dialog>) fecha.
                    if (event.target === event.currentTarget) {
                        closeDialog();
                    }
                }}
                ref={dialogRef}
            >
                <div aria-busy={pending} className="p-5 sm:p-7" key={session}>
                    <div className="flex items-center justify-between gap-4">
                        <h2
                            className="text-xs font-semibold tracking-[0.18em] text-sloth-moss uppercase"
                            id="new-task-title"
                        >
                            Nova tarefa
                        </h2>
                        <button
                            aria-label="Fechar"
                            className="-mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-xl text-sloth-muted transition hover:bg-sloth-beige"
                            onClick={closeDialog}
                            type="button"
                        >
                            <span aria-hidden="true">×</span>
                        </button>
                    </div>

                    {loadFailed ? (
                        <div
                            className="mt-3 rounded-2xl bg-sloth-terracotta/10 p-4 text-sm text-sloth-ink"
                            role="alert"
                        >
                            <p>Não foi possível carregar as categorias.</p>
                            <button
                                className="mt-3 min-h-10 cursor-pointer rounded-xl border border-sloth-border bg-sloth-card px-4 text-sm font-medium text-sloth-forest transition hover:bg-sloth-beige"
                                onClick={loadCategories}
                                type="button"
                            >
                                Tentar de novo
                            </button>
                        </div>
                    ) : null}
                    {categories !== null && categories.length === 0 ? (
                        <p className="mt-3 rounded-2xl bg-sloth-beige/50 p-4 text-sloth-muted">
                            Nenhuma categoria disponível. Execute o seed do
                            Supabase antes de criar tarefas.
                        </p>
                    ) : (
                        <>
                            {error ? (
                                <p
                                    className="mt-3 rounded-2xl border border-sloth-terracotta/30 bg-sloth-terracotta/10 px-4 py-3 text-sm text-sloth-ink"
                                    ref={errorRef}
                                    role="alert"
                                >
                                    {error}
                                </p>
                            ) : null}
                            <NewTaskForm
                                categories={categories}
                                onSubmit={handleSubmit}
                                pending={pending}
                            />
                        </>
                    )}
                </div>
            </dialog>
        </>
    );
}
