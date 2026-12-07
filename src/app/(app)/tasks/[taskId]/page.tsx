import { notFound, redirect } from "next/navigation";

import {
    getTask,
    listAttachments,
    listCategories,
    listReminders,
    listSubtasks,
} from "@/features/tasks/data";
import { TaskDetailView } from "@/features/tasks/task-detail-view";
import { getCurrentUser } from "@/lib/api/server";

type TaskDetailPageProps = {
    params: Promise<{
        taskId: string;
    }>;
};

export default async function TaskDetailPage({ params }: TaskDetailPageProps) {
    const user = await getCurrentUser();

    if (!user) {
        redirect("/login");
    }

    const { taskId } = await params;
    // Tudo em paralelo; a tarefa vem primeiro para uma excluída virar 404.
    const lists = Promise.all([
        listSubtasks(taskId),
        listReminders(taskId),
        listAttachments(taskId),
        listCategories(),
    ]);
    lists.catch(() => undefined);
    const task = await getTask(taskId);

    if (!task) {
        notFound();
    }

    const [subtasks, reminders, attachments, categories] = await lists;

    return (
        <main className="min-h-screen px-4 py-5 sm:px-8 sm:py-8">
            <div className="mx-auto w-full max-w-5xl">
                <TaskDetailView
                    attachments={attachments}
                    categories={categories}
                    key={task.id}
                    reminders={reminders}
                    subtasks={subtasks}
                    task={task}
                />
            </div>
        </main>
    );
}
