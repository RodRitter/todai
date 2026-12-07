import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NewspaperStore } from "./newspaper-store.ts";
import { parseNewspaperRequest, parseArticles, readHistory } from "./newspaper-history.ts";
import { openNewspaperTools } from "./newspaper-tools.ts";
import { createWorkspaceChatRunner, type WorkspaceChatRunner } from "./workspace-chat-runner.ts";
import { agentOutputPolicy } from "./agent-output-policy.ts";
import { TaskStore } from "./task-store.ts";
export function startNewspaper(path: string, workspaceId: string, input: unknown, options: { runner?: WorkspaceChatRunner } = {}) {
  const request = parseNewspaperRequest(input), store = new NewspaperStore(path, workspaceId), id = randomUUID();
  try {
    if (store.begin(id)) void generate();
    return store.state();
  } finally { store.close(); }
  async function generate() {
    const db = new NewspaperStore(path, workspaceId);
    let tasks: TaskStore | undefined;
    const signal = AbortSignal.timeout(600000);
    let tools: Awaited<ReturnType<typeof openNewspaperTools>> | undefined;
    let tracking = false;
    try {
      tasks = new TaskStore(path, workspaceId);
      const root = tasks.getWorkspacePath();
      const source = await readHistory(root, request);
      let articles = [] as ReturnType<typeof parseArticles>;
      if (source.commits.length) {
        const skill = await readFile(join(process.cwd(), ".agents/skills/newspaper-chronicle/SKILL.md"), "utf8");
        tools = await openNewspaperTools(root, source.commits, signal);
        tasks.usage().beginWorkspaceChat(id, request.model, request.effort, "Todai Times", "background"); tracking = true;
        const raw = await (options.runner ?? createWorkspaceChatRunner())({ kind: "newspaper", prompt: [skill, agentOutputPolicy, "Use only the supplied Git tools. Return JSON only. Request data:", JSON.stringify({ ...request, head: source.head, commitCount: source.commits.length })].join("\n\n"),
          session: { ...request, id, title: "Todai Times", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), running: true, error: null, messages: [], activities: [] }, connection: tools.connection, signal, onUsage: tokens => tasks!.usage().record(id, tokens) });
        signal.throwIfAborted();
        articles = parseArticles(raw, source.commits);
      }
      db.finish(id, { ...request, ...source, articles, generatedAt: new Date().toISOString() });
      if (tracking) tasks!.usage().finish(id, "Complete");
    } catch (error) {
      db.finish(id, undefined, error instanceof Error ? error.message : "Generation failed.");
      if (tracking) tasks!.usage().finish(id, "Failed");
    } finally { tools?.close(); tasks?.close(); db.close(); }
  }
}
