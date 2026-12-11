"use client";

import { useState } from "react";
import type { RunHistoryEntry } from "@/domain/execution";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { notifyOperation } from "@/components/ui/toast";
import { RunActivity } from "./run-activity";
import { RunGoals } from "./run-goals";

export function CommentRun({ run, body, active = true, onResume }: {
  run: RunHistoryEntry;
  body?: string;
  active?: boolean;
  onResume?: (runId: string) => Promise<void>;
}) {
  const [resuming, setResuming] = useState(false);
  const outcome = run.status === "Failed" || run.status === "Interrupted" || run.status === "Stopped" || run.status === "Waiting" ? run.status : undefined;
  const failed = outcome !== undefined && outcome !== "Waiting";
  return <div className="space-y-2">
    <RunActivity activity={run.activity ?? []} running={run.status === "Running"} queued={run.status === "Queued"}
      agentName={run.agentName} outcome={outcome}
      startedAt={run.startedAt} finishedAt={run.finishedAt} active={active} />
    <RunGoals goals={run.goals ?? []} running={run.status === "Running"} />
    {failed && run.summary && run.summary !== body && <Markdown>{run.summary}</Markdown>}
    {run.canResume && onResume && <Button type="button" size="xs" variant="ghost-muted" disabled={resuming} onClick={async () => {
      setResuming(true);
      try {
        await notifyOperation(() => onResume(run.id), { loading: "Queuing recovery…", success: "Recovery queued.", error: error => error instanceof Error ? error.message : "Could not resume the agent." });
      } catch { /* The toast displays the error. */ }
      finally { setResuming(false); }
    }}>{resuming ? "Resuming…" : "Resume"}</Button>}
  </div>;
}
