import { withTaskStore } from "../../../../server/database.ts";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const taskId = new URL(request.url).searchParams.get("taskId");
    if (!taskId) throw new Error("Choose a task.");
    return Response.json(withTaskStore(request, store => store.mergeOptions(taskId)));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not load branches." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const { taskId, targetBranch } = await request.json();
    if (typeof taskId !== "string") throw new Error("Choose a task.");
    return Response.json(withTaskStore(request, store => store.mergeWorktree(taskId, targetBranch)));
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Could not merge the task branch." }, { status: 409 });
  }
}
