"use client";

import { useState } from "react";
import { CircleCheck, CircleX, Clock, History, LoaderCircle } from "lucide-react";
import type { RunHistoryEntry } from "@/domain/execution";
import { Button } from "@/components/ui/button";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { Markdown } from "@/components/ui/markdown";
import { notifyOperation } from "@/components/ui/toast";
import { RunActivity } from "./run-activity";
import { RunGoals } from "./run-goals";
import { AgentStatus } from "./agent-status";
import { loadRunHistory, useRunHistory } from "./use-run-history";

export function RunHistory({ taskId, load = loadRunHistory, active = true, running = false, entries, onResume }: {
  taskId: string;
  load?: typeof loadRunHistory;
  active?: boolean;
  running?: boolean;
  entries?: RunHistoryEntry[];
  onResume?: (runId: string) => Promise<void>;
}) {
  const [chosenOpen, setOpen] = useState<boolean>();
  const open = chosenOpen ?? running;
  const { runs: loaded, loading, error, retry } = useRunHistory(taskId, active && open && entries === undefined, "history", load);
  const runs = entries ?? loaded;
  const [resuming, setResuming] = useState<string>();
  return <Trace>
    <TraceCollapsible open={open} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger>
        <TraceIcon><History /></TraceIcon>
        <TraceTitle>Run history</TraceTitle>
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent keepMounted>
        {error && entries === undefined && <div role="alert">
          Could not refresh run history.
          <Button type="button" size="sm" variant="ghost-muted" onClick={retry}>Retry</Button>
        </div>}
        {!runs.length && !error && <p role="status">{entries === undefined && loading ? "Loading runs…" : "No runs yet."}</p>}
        <Trace role="list" aria-label="Agent runs">
          {runs.map(run => {
            const failed = ["Failed", "Interrupted", "Stopped"].includes(run.status);
            const status = run.status === "Running" ? "running" : failed ? "error" : ["Queued", "Waiting"].includes(run.status) ? "pending" : "complete";
            const Icon = status === "running" ? LoaderCircle : status === "error" ? CircleX : status === "pending" ? Clock : CircleCheck;
            return <Trace role="listitem" key={run.id}>
              <TraceLine status={status}>
                <TraceIcon motion={status === "running" ? "spin" : "none"}><Icon /></TraceIcon>
                <TraceTitle>{run.agentName}</TraceTitle>
                <AgentStatus status={run.status} />
              </TraceLine>
              <TraceDescription>
                <p>{run.finishedAt ? "Finished" : run.startedAt ? "Started" : "Queued"}{" "}
                  <time dateTime={run.finishedAt ?? run.startedAt ?? run.createdAt}>
                    {new Date(run.finishedAt ?? run.startedAt ?? run.createdAt).toLocaleString()}
                  </time>
                  {run.resumedFromRunId && " · Continued from a previous attempt"}
                </p>
                <RunGoals goals={run.goals ?? []} running={run.status === "Running"} />
                <RunActivity activity={run.activity ?? []} running={run.status === "Running"} startedAt={run.startedAt} finishedAt={run.finishedAt} active={active && open} />
                {run.summary && (failed ? <Markdown>{run.summary}</Markdown> : <TraceCollapsible>
                  <TraceCollapsibleTrigger size="xs">View summary</TraceCollapsibleTrigger>
                  <TraceCollapsibleContent keepMounted><Markdown>{run.summary}</Markdown></TraceCollapsibleContent>
                </TraceCollapsible>)}
                {run.canResume && onResume && <Button type="button" size="sm" variant="outline" disabled={Boolean(resuming)} onClick={async () => {
                  setResuming(run.id);
                  try {
                    await notifyOperation(() => onResume(run.id), { loading: "Queuing recovery…", success: "Recovery queued.", error: error => error instanceof Error ? error.message : "Could not resume the agent." });
                    retry();
                  } catch { /* The toast displays the error. */ }
                  finally { setResuming(undefined); }
                }}>{resuming === run.id ? "Resuming…" : "Resume"}</Button>}
              </TraceDescription>
            </Trace>;
          })}
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  </Trace>;
}
