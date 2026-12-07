import { withTaskStore } from "@/server/database";
import { NewspaperStore } from "@/server/newspaper-store";
import { startNewspaper } from "@/server/newspaper-service";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  try { return withTaskStore(request, tasks => { tasks.getWorkspace(); const store = new NewspaperStore(tasks.databasePath, tasks.workspaceId); try { return Response.json(store.state()); } finally { store.close(); } }); }
  catch (error) { return Response.json({ error: String(error) }, { status: 400 }); }
}
export async function POST(request: Request) {
  try { const input = await request.json(); return withTaskStore(request, tasks => Response.json(startNewspaper(tasks.databasePath, tasks.workspaceId, input), { status: 202 })); }
  catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Generation failed." }, { status: 400 }); }
}
