import { randomUUID } from "node:crypto";
import { openTaskStore } from "../../../server/database.ts";
import { intentProfile } from "../../../server/comment-intent.ts";
import { parseTextRefinement } from "../../../server/text-refinement.ts";
import { createWorkspaceChatRunner } from "../../../server/workspace-chat-runner.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const active = new Set<string>();

export async function POST(request: Request) {
  const workspaceId = request.headers.get("X-Todai-Workspace");
  if (!workspaceId) return Response.json({ error: "A workspace ID is required." }, { status: 400 });
  if (active.has(workspaceId)) return Response.json({ error: "Text refinement is already running. Try again when it finishes." }, { status: 409 });
  let tasks;
  const id = randomUUID();
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(30000)]);
  active.add(workspaceId);
  try {
    const input = parseTextRefinement(await request.json());
    tasks = openTaskStore(workspaceId);
    const limit = tasks.getCreditLimit();
    if (limit > 0 && tasks.usage().trackedCredits().trackedCredits >= limit) throw new Error("The workspace credit limit was reached.");
    const profile = intentProfile(tasks.getDefaultExecutor());
    const usage = tasks.usage();
    usage.beginWorkspaceChat(id, profile.model, profile.effort, "Refine Text", "background");
    const text = await createWorkspaceChatRunner()({
      kind: "text-refinement", refinement: input,
      session: { id, title: input.title, tool: profile.tool, model: profile.model, effort: profile.effort,
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), running: false,
        error: null, messages: [], activities: [] },
      connection: { url: "", token: "" }, signal, onUsage: tokens => usage.record(id, tokens),
    });
    signal.throwIfAborted();
    if (!text.trim() || text.length > 40000) throw new Error("The refined text is empty or too long. Try a smaller selection.");
    usage.finish(id, "Complete");
    return Response.json({ text });
  } catch (error) {
    tasks?.usage().finish(id, signal.aborted ? "Interrupted" : "Failed");
    return Response.json({ error: error instanceof Error ? error.message : "Could not refine text. Try again." }, { status: 400 });
  } finally { active.delete(workspaceId); tasks?.close(); }
}
