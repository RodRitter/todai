import { notFound, redirect } from "next/navigation";
import { resolveTaskReference } from "@/server/database";
import { TaskReferenceView } from "@/components/tasks/task-reference-view";

export default async function TaskReferencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reference = resolveTaskReference(id);
  if (!reference) notFound();
  if (!reference.task.archivedAt && reference.task.boardId) {
    const query = new URLSearchParams({ workspace: reference.workspace.id, board: reference.task.boardId, task: reference.task.id });
    redirect(`/?${query}`);
  }
  return <TaskReferenceView task={reference.task} workspaceName={reference.workspace.name} />;
}
