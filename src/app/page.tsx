import { PersistentWorkspace } from "@/components/tasks/persistent-workspace";
import { resolveTaskReference } from "@/server/database";
import { redirect } from "next/navigation";

export default async function Home({ searchParams }: { searchParams: Promise<{ task?: string; workspace?: string; board?: string }> }) {
  const { task, workspace, board } = await searchParams;
  if (typeof task === "string") {
    const reference = resolveTaskReference(task);
    if (reference?.task.archivedAt) redirect(`/tasks/${encodeURIComponent(task)}`);
    if (reference?.task.boardId && (workspace !== reference.workspace.id || board !== reference.task.boardId)) {
      const query = new URLSearchParams({ workspace: reference.workspace.id, board: reference.task.boardId, task });
      redirect(`/?${query}`);
    }
  }
  return <PersistentWorkspace />;
}
