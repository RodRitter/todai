import type { RunRequest } from "./execution-service.ts";

// Recovery is evidence, not a replay of the executor's conversation. Keep the
// full records in the store; bound only the copy sent to the model.
export function promptRecovery(recovery: NonNullable<RunRequest["recovery"]>) {
  const recent = recovery.activity.slice(-40);
  const failures = recovery.activity.filter(step => step.status === "error" || step.status === "interrupted").slice(-10);
  const selected = new Set([...recent, ...failures]);
  const activity = recovery.activity.filter(step => selected.has(step)).map(step => ({
    id: step.id,
    status: step.status,
    title: excerpt(step.title, 512),
    ...(step.detail ? { detail: excerpt(step.detail, 1200) } : {}),
    ...(step.toolName ? { toolName: excerpt(step.toolName, 200) } : {}),
    ...(step.filePath ? { filePath: excerpt(step.filePath, 512) } : {}),
    createdAt: step.createdAt,
    updatedAt: step.updatedAt,
  }));
  return {
    ...recovery,
    activity,
    activityContext: {
      totalSteps: recovery.activity.length,
      omittedSteps: recovery.activity.length - activity.length,
      note: "This is a limited activity excerpt. Older steps and long output can be omitted. Full records remain in Todai. Use saved progress and inspect workspace changes. Verify uncertain results before repeating operations. Omitted activity does not establish success or approval.",
    },
  };
}

function excerpt(value: string, limit: number) {
  if (value.length <= limit) return value;
  const marker = "\n[Output omitted]\n";
  const remaining = limit - marker.length;
  return value.slice(0, Math.ceil(remaining / 2)) + marker + value.slice(-Math.floor(remaining / 2));
}
