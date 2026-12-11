import { codeWorkspace } from "./code-workspace.ts";
import { runWithUsage } from "./usage-store.ts";
import type { TokenUsage } from "../domain/usage.ts";
import { openRunArtifacts, type RunArtifactConnection } from "./run-artifacts.ts";
import { executionWorkspacePath } from "./workspace-settings.ts";
import { orderedReplies } from "./comment-intent.ts";
import { parseFeedback } from "./feedback.ts";
import { processIdentity } from "./process-identity.ts";
import { setTimeout } from "node:timers/promises";
import type { TaskStore, AgentRun } from "./task-store.ts";
import type { Task } from "../domain/task.ts";

export type RunRequest = {
  codeWorkspaceStage?: "inspect" | "edit";
  codeWorkspaceContext?: string;
  progress?: import("../domain/run-progress.ts").RunProgress;
  recovery?: { runId: string; status: string; summary: string | null; activity: import("../domain/execution.ts").RunActivity[] };
  onActivity?: (activity: import("../domain/execution.ts").RunActivityUpdate) => void;
  onUsage?: (usage: TokenUsage) => void;
  userName?: string;
  workspaceMemory?: import("../domain/memory.ts").MemoryContext;
  run: AgentRun;
  task: Task;
  workspace: string;
  signal: AbortSignal;
  onStart: (pid: number) => void;
  artifacts?: RunArtifactConnection;
  attachments?: import("./artifact-content.ts").AttachmentContext[];
  privateChat?: { toolsEnabled?: boolean; messages: import("../domain/task.ts").TaskComment[]; candidates?: import("../domain/column-agent.ts").AgentProfile[] };
};
export type Runner = (request: RunRequest) => Promise<string>;

export class ExecutionService {
  private store: TaskStore;
  private runner: Runner;
  constructor(
    store: TaskStore,
    runner: Runner,
  ) {
    this.store = store;
    this.runner = runner;
  }
  save(input: unknown) {
    return this.store.save(input);
  }
  delete(id: string) {
    this.store.delete(id);
  }
  list() {
    return this.store.list();
  }
  history(taskId: string) {
    return this.store.history(taskId);
  }
  async drain() {
    for (const run of this.store.history()) {
      if (
        run.status !== "Running" ||
        (run.ownerPid &&
          run.ownerIdentity &&
          processIdentity(run.ownerPid) === run.ownerIdentity)
      )
        continue;
      if (
        run.runnerPid &&
        run.runnerIdentity &&
        processIdentity(run.runnerPid) === run.runnerIdentity
      ) {
        // The executor and its commands share a process group. Stop orphaned work before claiming another run.
        try {
          process.kill(-run.runnerPid, "SIGKILL");
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error;
        }
        for (
          let attempt = 0;
          attempt < 100 && processExists(-run.runnerPid);
          attempt++
        )
          await setTimeout(50);
        if (processExists(-run.runnerPid))
          throw new Error("Waiting for the previous agent process to stop.");
      }
      this.store.finishRun(
        run.id,
        "Interrupted",
        "Agent run interrupted because the app stopped. Workspace changes were preserved. Select Resume to inspect saved progress and continue.",
      );
    }
    while (true) {
      const run = this.store.claimRun();
      if (!run) return;
      const task = this.store.list().find((task) => task.id === run.taskId)!;
      const controller = new AbortController();
      const checkInterruption = setInterval(() => {
        if (this.store.interruptionRequested(run.id)) controller.abort();
      }, 50);
      let summary: string;
      let artifacts: Awaited<ReturnType<typeof openRunArtifacts>> | undefined;
      try {
        this.store.validateRecoveryRun(run.id);
        const sourceWorkspace = executionWorkspacePath(run.workspacePath);
        const code = codeWorkspace(this.store, task.id, sourceWorkspace);
        if (run.kind !== "intent") artifacts = await openRunArtifacts(this.store, run, controller.signal, undefined, undefined,
          run.kind === "memory" || run.profile.permissions === "read-only" ? undefined : code.request);
        if (this.store.interruptionRequested(run.id)) controller.abort();
        controller.signal.throwIfAborted();
        const onActivity: NonNullable<RunRequest["onActivity"]> = activity => this.store.recordActivity(run.id, activity);
        const memoryStep = { id: "setup:memory", title: `Checking memories for ${task.title.slice(0, 80)}` };
        onActivity({ ...memoryStep, status: "running" });
        let workspaceMemory: RunRequest["workspaceMemory"];
        try {
          workspaceMemory = this.store.memoryContext(`${task.title} ${task.description}`);
          onActivity({ ...memoryStep, status: "complete", detail: workspaceMemory.entries.map((entry) => `${entry.title} (${entry.id}, revision ${entry.revision})`).join("\n") || "No matching memory was supplied." });
        } catch (error) {
          onActivity({ ...memoryStep, status: "error" });
          throw error;
        }
        const workspace = run.kind === "intent" || run.kind === "memory"
          ? sourceWorkspace : this.store.taskReadWorkspace(task.id, sourceWorkspace);
        if (!run.kind || run.kind === "reply") this.store.recordExecutionWorkspace(run.id, workspace);
        const previous = run.resumedFromRunId ? this.store.history(task.id).find(item => item.id === run.resumedFromRunId) : undefined;
        summary = await runWithUsage(this.store, (request) => run.kind === "intent" || run.kind === "memory"
          ? this.runner(request) : code.run(this.runner, request, () => Boolean(artifacts?.feedback)), {
          onActivity,
          userName: this.store.getUserName(),
          workspaceMemory,
          artifacts: artifacts?.connection,
          progress: !run.kind || run.kind === "reply" ? this.store.getProgress(run.id) : undefined,
          recovery: previous ? { runId: previous.id, status: previous.status, summary: previous.summary, activity: this.store.runActivity(previous.id) } : undefined,
          run,
          task: this.store.executionTask(task.id),
          workspace,
          signal: controller.signal,
          onStart: (pid) => {
            this.store.recordRunner(run.id, pid);
            if (this.store.interruptionRequested(run.id)) controller.abort();
          },
        });
        artifacts?.close();
        if (run.kind === "intent") {
          const order = orderedReplies(summary, run.replyPlan ?? []);
          this.store.finishRun(run.id, "Complete", order.length ? `Reply order: ${order.map((agent) => agent.name).join(" → ")}.` : "No agent replies requested.", undefined, order);
          continue;
        }
        const feedback = run.kind === "memory" ? undefined : artifacts?.feedback ?? parseFeedback(summary);
        this.store.finishRun(run.id, feedback ? "Waiting" : "Complete", feedback?.question ?? summary, feedback?.recommendation, undefined, artifacts?.pending, feedback?.responseType, feedback?.questions);
      } catch (error) {
        artifacts?.close();
        this.store.finishRun(
          run.id,
          "Failed",
          `Agent run failed: ${error instanceof Error ? error.message : "Unknown execution error."}${run.kind === "intent" ? " No replies were started because the intended responders could not be determined. Post the comment again to retry." : ""}`,
        );
        continue;
      } finally {
        artifacts?.close();
        clearInterval(checkInterruption);
      }
    }
  }
}

function processExists(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}
