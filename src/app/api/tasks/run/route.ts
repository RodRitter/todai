import { withTaskStore } from "../../../../server/database.ts";
import { execution } from "../../../../server/execution.ts";
import { RunValidationError } from "../../../../server/task-store.ts";
import type { RunHistoryEntry } from "../../../../domain/execution.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const taskId = new URL(request.url).searchParams.get("taskId");
  if (!taskId) return Response.json({ error: "A task ID is required." }, { status: 400 });
  try {
    const history = withTaskStore(request, (store) => store.history(taskId)
      .filter((run) => run.kind !== "intent" && !store.getProgress(run.id).commentDeleted)
      .reverse()
      .map((run): RunHistoryEntry => {
        const progress = store.getProgress(run.id);
        return {
          ...(progress.revision > 0 ? { goals: progress.goals, progressId: progress.id, progressCommentId: progress.commentId } : {}),
          ...(run.resumedFromRunId ? { resumedFromRunId: run.resumedFromRunId } : {}),
          ...(!store.resumeReason(run.id) ? { canResume: true } : {}),
          id: run.id, commentId: run.kind === "reply" ? run.commentId ?? undefined : undefined, agentId: run.profile.id, agentName: run.profile.name, status: run.status,
          createdAt: run.createdAt, startedAt: run.startedAt,
          finishedAt: run.finishedAt, summary: run.summary, activity: store.runActivity(run.id),
        };
      }));
    return Response.json(history);
  } catch {
    return Response.json({ error: "Could not load run history." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const { taskId, resumeRunId } = await request.json();
    const task = withTaskStore(request, (store) => resumeRunId === undefined ? store.runTask(taskId) : store.resumeTask(taskId, resumeRunId));
    execution();
    return Response.json(task);
  } catch (error) {
    if (error instanceof RunValidationError)
      return Response.json({ error: error.message }, { status: 409 });
    return Response.json({ error: "Could not start the agent. Reload the task and try again." }, { status: 400 });
  }
}
