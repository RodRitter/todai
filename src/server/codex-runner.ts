import { codexActivity } from "./run-activity.ts";
import { parseUsage } from "./usage-rates.ts";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Runner } from "./execution-service.ts";
import { runCli } from "./cli-process.ts";
import { agentPrompt } from "./agent-prompt.ts";

export function createCodexRunner(executable = "codex"): Runner {
  return async (request) => {
    const { run, workspace, onStart, signal } = request;
    const input = agentPrompt(request);
    // Leave room below the CLI's 1,048,576-character turn input limit.
    // Never cut instructions, Human feedback, or progress to fit the request.
    if (input.length > 1_000_000) {
      throw new Error(`Codex input is too large (${input.length} characters; Todai limit: 1000000). Recovery logs are already limited. Reduce task or chat context, or move long reference text into artifacts. Instructions, feedback, and saved progress were not truncated.`);
    }
    const directory = await mkdtemp(join(tmpdir(), "todai-handover-"));
    const output = join(directory, "handover.txt");
    try {
      await runCli({ executable, label: "Codex CLI", cwd: workspace, stopChildren: Boolean(request.task.worktree), onStart, signal, input, timeout: run.kind === "intent" ? 60000 : run.kind === "memory" ? 300000 : 0,
        onStdoutLine: (line) => {
          let event;
          try { event = JSON.parse(line); } catch { return; }
          const activity = codexActivity(event);
          if (activity) request.onActivity?.(activity);
          if (event?.type !== "turn.completed") return;
          const usage = parseUsage(event.usage);
          if (usage) request.onUsage?.(usage);
        }, args: [
            "exec", "--json",
            ...((run.kind === "memory" || (request.privateChat && !request.privateChat.toolsEnabled)) ? [
              "--disable", "shell_tool", "--disable", "apps", "--disable", "plugins",
              "--disable", "browser_use", "--disable", "computer_use",
              "--config", "mcp_servers={}",
            ] : []),
            ...(request.artifacts ? [
              "--config", `mcp_servers.todai_artifacts.url=${JSON.stringify(request.artifacts.url)}`,
              "--config", `mcp_servers.todai_artifacts.http_headers={ Authorization = ${JSON.stringify(`Bearer ${request.artifacts.token}`)} }`,
              "--config", "mcp_servers.todai_artifacts.required=true",
              "--config", "mcp_servers.todai_artifacts.tool_timeout_sec=300",
              "--config", 'mcp_servers.todai_artifacts.default_tools_approval_mode="approve"',
            ] : []),
            "--cd",
            workspace,
            "--model",
            run.profile.model,
            "--config",
            `model_reasoning_effort=${JSON.stringify(run.profile.effort)}`,
            "--config",
            'approval_policy="never"',
            "--sandbox",
            request.codeWorkspaceStage === "inspect" ? "read-only" : run.profile.permissions,
            "--skip-git-repo-check",
            "--ephemeral",
            "--color",
            "never",
            "--output-last-message",
            output,
            "-",
          ] });
      const summary = (await readFile(output, "utf8").catch((error) => {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
        throw error;
      })).trim();
      if (!summary) throw new Error("Codex CLI finished without a handover. Check the task before retrying.");
      return summary;
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };
}
