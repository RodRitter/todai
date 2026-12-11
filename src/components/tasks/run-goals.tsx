"use client";

import { useState } from "react";
import { CircleCheck, CircleX, Clock, ListChecks, LoaderCircle } from "lucide-react";
import type { RunGoal } from "@/domain/run-progress";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";

const goalStates = {
  pending: { label: "Pending", status: "pending", Icon: Clock },
  in_progress: { label: "In progress", status: "running", Icon: LoaderCircle },
  complete: { label: "Complete", status: "complete", Icon: CircleCheck },
  blocked: { label: "Blocked", status: "error", Icon: CircleX },
} as const;

export function RunGoals({ goals, running = false }: { goals: RunGoal[]; running?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!goals.length) return null;
  const blocked = goals.filter(goal => goal.status === "blocked");
  return <Trace>
    <TraceCollapsible open={open} onOpenChange={setOpen}>
      <TraceCollapsibleTrigger size="sm">
        <TraceLine status={blocked.length ? "error" : "complete"}>
          <TraceIcon><ListChecks /></TraceIcon>
          <TraceTitle>Goals: {goals.filter(goal => goal.status === "complete").length} of {goals.length} complete</TraceTitle>
        </TraceLine>
      </TraceCollapsibleTrigger>
      {!open && blocked.map(goal => <TraceLine key={goal.id} status="error"><TraceIcon><CircleX /></TraceIcon><TraceTitle wrap>Blocked: {goal.title}</TraceTitle></TraceLine>)}
      <TraceCollapsibleContent keepMounted>
        <Trace role="list" aria-label="Agent goals">
          {goals.map(goal => {
            const { label, status, Icon } = goalStates[goal.status];
            const active = running && goal.status === "in_progress";
            return <TraceLine key={goal.id} role="listitem" status={status === "running" && !active ? "pending" : status}>
              <TraceIcon motion={active ? "spin" : "none"}><Icon /></TraceIcon>
              <TraceTitle wrap>{goal.title} — {label}</TraceTitle>
            </TraceLine>;
          })}
        </Trace>
      </TraceCollapsibleContent>
    </TraceCollapsible>
  </Trace>;
}
