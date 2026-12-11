import { parseFeedback } from "./feedback.ts";
import type { TokenUsage } from "../domain/usage.ts";
import type { Runner, RunRequest } from "./execution-service.ts";
import type { TaskStore } from "./task-store.ts";

// A run requests a writable checkout only after inspection establishes a need to edit.
export function codeWorkspace(store: TaskStore, taskId: string, source: string) {
  let reason: string | undefined;
  const enabled = store.getWorktreesEnabled();
  return {
    request: enabled ? (value: string) => {
      if (!value.trim()) throw new Error("Describe the required code changes.");
      reason = value;
    } : undefined,
    async run(runner: Runner, request: RunRequest, feedback: () => boolean = () => false) {
      const inspect = enabled && request.run.profile.permissions !== "read-only";
      let inspectionUsage: TokenUsage | undefined;
      const summary = await runner({ ...request, ...(inspect ? { codeWorkspaceStage: "inspect" as const } : {}),
        onUsage: usage => { inspectionUsage = usage; request.onUsage?.(usage); } });
      if (!inspect || !reason || feedback() || parseFeedback(summary)) return summary;
      request.signal.throwIfAborted();
      const workspace = store.taskWorkspace(taskId, source, request.onActivity);
      if (!request.privateChat) store.recordExecutionWorkspace(request.run.id, workspace, true);
      return runner({ ...request, workspace, task: store.executionTask(taskId), codeWorkspaceStage: "edit",
        codeWorkspaceContext: summary,
        onUsage: usage => request.onUsage?.({
          input_tokens: (inspectionUsage?.input_tokens ?? 0) + usage.input_tokens,
          cached_input_tokens: (inspectionUsage?.cached_input_tokens ?? 0) + usage.cached_input_tokens,
          output_tokens: (inspectionUsage?.output_tokens ?? 0) + usage.output_tokens,
          ...((inspectionUsage?.reasoning_output_tokens !== undefined || usage.reasoning_output_tokens !== undefined)
            ? { reasoning_output_tokens: (inspectionUsage?.reasoning_output_tokens ?? 0) + (usage.reasoning_output_tokens ?? 0) } : {}),
        }),
      });
    },
  };
}
