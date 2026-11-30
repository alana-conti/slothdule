"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";

import { useToast } from "@/components/sloth/toast";
import { updateHabitAction } from "@/features/habits/actions";
import { NewHabitForm, type EditableHabit } from "@/features/habits/new-habit-form";

type EditHabitControlProps = {
    habit: EditableHabit & { id: string };
};

/** Botão "Editar hábito" e o pop-up com o mesmo formulário do novo hábito. */
export function EditHabitControl({ habit }: EditHabitControlProps) {
    const dialogRef = useRef<HTMLDialogElement>(null);
    // Muda a cada abertura para o formulário voltar aos valores salvos.
    const [session, setSession] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const [pending, startTransition] = useTransition();
    const { toast } = useToast();

    function open() {
        setSession((current) => current + 1);
        setError(null);
        dialogRef.current?.showModal();
    }

    function close() {
        dialogRef.current?.close();
    }

    // Envio controlado: não perde o que foi preenchido se der erro.
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (pending) {
            return;
        }

        const formData = new FormData(event.currentTarget);
        setError(null);

        startTransition(async () => {
            try {
                const result = await updateHabitAction(habit.id, formData);

                if (!result.ok) {
                    setError(result.error);
                    return;
                }

                close();
                toast({
                    description: `“${result.title}” foi ajustado. Os cuidados de antes continuam com ele.`,
                    title: "Hábito atualizado",
                });
            } catch {
                setError("Não foi possível salvar o hábito.");
            }
        });
    }

    return (
        <>
            <button
                aria-haspopup="dialog"
                className="min-h-11 cursor-pointer rounded-xl border border-sloth-border px-3 text-sm font-semibold text-sloth-forest transition hover:bg-sloth-beige focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sloth-forest"
                onClick={open}
                type="button"
            >
                Editar hábito
            </button>
            <dialog
                aria-labelledby="edit-habit-title"
                className="m-auto max-h-[90vh] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-sloth-border bg-sloth-card text-sloth-ink shadow-soft backdrop:bg-sloth-ink/40"
                onClick={(event) => {
                    if (event.target === event.currentTarget) {
                        close();
                    }
                }}
                ref={dialogRef}
            >
                <div aria-busy={pending} className="p-6 sm:p-8" key={session}>
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <p className="text-xs font-semibold tracking-[0.18em] text-sloth-moss uppercase">
                                Editar hábito
                            </p>
                            <h2 className="mt-2 text-2xl font-semibold text-sloth-ink" id="edit-habit-title">
                                Ajustar o hábito
                            </h2>
                            <p className="mt-1 text-sm text-sloth-muted">
                                Mude o que precisar. Nada do que você já cuidou se perde.
                            </p>
                        </div>
                        <button
                            aria-label="Fechar"
                            className="-mt-1 -mr-2 inline-flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-xl text-sloth-muted transition hover:bg-sloth-beige"
                            onClick={close}
                            type="button"
                        >
                            <span aria-hidden="true">×</span>
                        </button>
                    </div>

                    <div className="mt-6 border-t border-sloth-border pt-6">
                        {error ? (
                            <p
                                className="mb-4 rounded-2xl border border-sloth-terracotta/30 bg-sloth-terracotta/10 px-4 py-3 text-sm text-sloth-ink"
                                role="alert"
                            >
                                {error}
                            </p>
                        ) : null}
                        {/* Só monta aberto: o autoFocus do título não rouba o foco da página. */}
                        {session > 0 ? (
                            <NewHabitForm habit={habit} inFormation={0} onSubmit={handleSubmit} pending={pending} />
                        ) : null}
                    </div>
                </div>
            </dialog>
        </>
    );
}
