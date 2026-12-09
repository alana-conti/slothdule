import { listSubtasks } from "@/features/tasks/data";

/**
 * Passos da tarefa para o card aberto. É GET, não server action: actions vão
 * numa fila com a navegação e, pendentes, prendiam o roteador na página de
 * antes (abrir o card e clicar em "Detalhes" logo depois voltava para Hoje).
 */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ taskId: string }> },
) {
    const { taskId } = await params;

    try {
        return Response.json(await listSubtasks(taskId));
    } catch (error) {
        return Response.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "Não foi possível carregar os passos.",
            },
            { status: 502 },
        );
    }
}
