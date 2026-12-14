import { workspaceChatPrompt, workspaceChatTitlePrompt } from "../templates/prompts/workspace-chat.ts";
export { workspaceChatPrompt, workspaceChatTitlePrompt } from "../templates/prompts/workspace-chat.ts";
import { textRefinementPrompt, type TextRefinement } from "./text-refinement.ts";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { WorkspaceChat } from "../domain/workspace-chat.ts";
import type { TokenUsage } from "../domain/usage.ts";
import type { WorkspaceMcpConnection } from "./workspace-chat-tools.ts";
import { runCli } from "./cli-process.ts";
import { claudeSummary } from "./claude-runner.ts";
import { parseUsage } from "./usage-rates.ts";

export type WorkspaceChatRunRequest = {
  session: WorkspaceChat; connection: WorkspaceMcpConnection;
  signal: AbortSignal; onUsage: (usage: TokenUsage) => void;
} & ({ kind: "workspace-chat" | "workspace-chat-title" } | { kind: "text-refinement"; refinement: TextRefinement } | { kind: "newspaper"; prompt: string });
export type WorkspaceChatRunner = (request: WorkspaceChatRunRequest) => Promise<string>;
// These settings restrict both providers to this response's workspace MCP server.
export function workspaceChatArgs(request: WorkspaceChatRunRequest, directory: string, output: string) {
  const { session, connection } = request;
  const title = request.kind !== "workspace-chat" && request.kind !== "newspaper";
  if (session.tool === "claude") return [
    "--tools", "", "--strict-mcp-config", "--mcp-config", JSON.stringify({ mcpServers: title ? {} : { todai_workspace: { type: "http", url: connection.url, headers: { Authorization: `Bearer ${connection.token}` } } } }),
    ...(title ? [] : ["--allowedTools", "mcp__todai_workspace"]), "--setting-sources", "", "--disable-slash-commands",
    "-p", "--output-format", "stream-json", "--verbose", "--no-session-persistence", "--permission-prompts", "none",
    "--model", session.model, "--effort", session.effort, "--permission-mode", "dontAsk",
  ];
  return [
    "exec", "--json", "--disable", "shell_tool", "--disable", "apps", "--disable", "plugins", "--disable", "browser_use", "--disable", "computer_use", "--disable", "view_image", "--disable", "image_generation", "--disable", "multi_agent", "--disable", "multi_agent_v2", "--disable", "skill_search",
    "--config", "mcp_servers={}", "--config", "project_doc_max_bytes=0", "--config", 'web_search="disabled"',
    ...(title ? [] : ["--config", `mcp_servers.todai_workspace.url=${JSON.stringify(connection.url)}`,
    "--config", `mcp_servers.todai_workspace.http_headers={ Authorization = ${JSON.stringify(`Bearer ${connection.token}`)} }`,
    "--config", "mcp_servers.todai_workspace.required=true", "--config", "mcp_servers.todai_workspace.tool_timeout_sec=300", "--config", 'mcp_servers.todai_workspace.default_tools_approval_mode="approve"']),
    "--cd", directory, "--model", session.model, "--config", `model_reasoning_effort=${JSON.stringify(session.effort)}`, "--config", 'approval_policy="never"',
    "--sandbox", "read-only", "--skip-git-repo-check", "--ephemeral", "--color", "never", "--output-last-message", output, "-",
  ];
}
export function createWorkspaceChatRunner(executables = { codex: "codex", claude: "claude" }): WorkspaceChatRunner {
  return async request => {
    const directory = await mkdtemp(join(tmpdir(), "todai-workspace-chat-"));
    const output = join(directory, "response.txt"); let result = "";
    try {
      await runCli({ executable: executables[request.session.tool], label: request.session.tool === "codex" ? "Codex CLI" : "Claude Code",
        cwd: directory, stopChildren: true, signal: request.signal, onStart: () => {}, timeout: request.kind === "newspaper" ? 600000 : request.kind !== "workspace-chat" ? 30000 : 300000,
        input: request.kind === "newspaper" ? request.prompt : request.kind === "text-refinement" ? textRefinementPrompt(request.refinement) : request.kind === "workspace-chat-title" ? workspaceChatTitlePrompt(request.session) : workspaceChatPrompt(request.session), args: workspaceChatArgs(request, directory, output),
        onStdoutLine: line => {
          let event; try { event = JSON.parse(line); } catch { return; }
          if (event.type === "result") result = line;
          if (event.type === "turn.completed") { const usage = parseUsage(event.usage); if (usage) request.onUsage(usage); }
        },
      });
      const answer = request.session.tool === "claude" ? claudeSummary(result) : (await readFile(output, "utf8")).trim();
      if (!answer) throw new Error("The model returned an empty response. Send a message to continue.");
      return answer;
    } finally { await rm(directory, { recursive: true, force: true }); }
  };
}
