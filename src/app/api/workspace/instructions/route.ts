import { withTaskStore } from "@/server/database";
import { executionWorkspace } from "@/server/workspace-settings";
import { InstructionsError, listAgentFiles, parseAgentFileName, readInstructions, saveInstructions } from "@/server/workspace-instructions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failure(error: unknown) {
  return Response.json({ error: error instanceof InstructionsError ? error.message : "Could not access the agent file. Check the workspace and file permissions." }, { status: error instanceof InstructionsError ? error.status : 500 });
}

export function GET(request: Request) {
  try {
    const workspace = withTaskStore(request, executionWorkspace);
    const name = new URL(request.url).searchParams.get("file");
    if (name === null) return Response.json(listAgentFiles(workspace));
    const file = readInstructions(workspace, parseAgentFileName(name));
    if (!file.exists) throw new InstructionsError("This agent file no longer exists. Reload Agent Files.", 404);
    return Response.json(file);
  }
  catch (error) { return failure(error); }
}

export async function PUT(request: Request) {
  let input: unknown;
  try { input = await request.json(); }
  catch { return Response.json({ error: "Send valid JSON." }, { status: 400 }); }
  try { return Response.json(saveInstructions(withTaskStore(request, executionWorkspace), input, parseAgentFileName(new URL(request.url).searchParams.get("file") ?? "AGENTS.md"))); }
  catch (error) { return failure(error); }
}
