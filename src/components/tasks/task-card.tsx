"use client";

import { useRef } from "react";
import { MessageCircle, Paperclip } from "lucide-react";
import {
  Card,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TaskCardMetadata } from "./task-card-metadata";
import { AgentStatus } from "./agent-status";
import { loadRunHistory, useRunHistory } from "./use-run-history";
import type { Task } from "@/domain/task";

export type TaskCardProps = {
  task: Task;
  isDragging?: boolean;
  onEdit: (task: Task, tab?: "detail" | "activity") => void;
  onDragStart?: (task: Task) => void;
  onDragEnd?: () => void;
  loadActivity?: typeof loadRunHistory;
};

export function TaskCard({
  task,
  isDragging = false,
  onEdit,
  onDragStart,
  onDragEnd,
  loadActivity = loadRunHistory,
}: TaskCardProps) {
  const didDrag = useRef(false);
  const needsAttention = task.agentStatus === "Blocked" || task.agentStatus === "Failed";
  const commentCount = task.comments?.length ?? 0;
  const attachmentCount = new Set([
    ...(task.attachments ?? []),
    ...(task.comments ?? []).flatMap((comment) => comment.attachments ?? []),
  ].map((attachment) => attachment.attachmentId)).size;

  return (
    <Card
      variant="task"
      data-task-id={task.id}
      draggable
      role="button"
      tabIndex={0}
      aria-label={`Edit ${task.title}, ${task.agentStatus}`}
      aria-haspopup="dialog"
      interactive
      attention={needsAttention}
      dragging={isDragging}
      onPointerDown={() => {
        didDrag.current = false;
      }}
      onClick={() => {
        if (!isDragging && !didDrag.current) onEdit(task);
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onEdit(task);
        }
      }}
      onDragStart={(event) => {
        didDrag.current = true;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
        onDragStart?.(task);
      }}
      onDragEnd={onDragEnd}
    >
      <CardHeader>
        <TaskCardMetadata task={task} />
        <CardTitle title={task.title}>{task.title}</CardTitle>
      </CardHeader>
      <CardFooter className="text-xs">
        {task.agentStatus === "Running" ? (
          <TaskRunningStatus key={task.id} taskId={task.id} loadActivity={loadActivity} />
        ) : <AgentStatus status={task.agentStatus} variant="badge" />}
        <div className="flex flex-wrap items-center gap-2">
          {commentCount > 0 && (
            <Button
              type="button"
              variant="comment-badge"
              size="badge"
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                if (!isDragging && !didDrag.current) onEdit(task, "activity");
              }}
              aria-label={`${commentCount} ${commentCount === 1 ? "comment" : "comments"}`}
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              {commentCount}
            </Button>
          )}
          {attachmentCount > 0 && (
            <Button
              type="button"
              variant="comment-badge"
              size="badge"
              aria-haspopup="dialog"
              onClick={(event) => {
                event.stopPropagation();
                if (!isDragging && !didDrag.current) {
                  onEdit(task, task.attachments?.length ? "detail" : "activity");
                }
              }}
              aria-label={`${attachmentCount} file ${attachmentCount === 1 ? "attachment" : "attachments"}`}
            >
              <Paperclip className="size-4" aria-hidden="true" />
              {attachmentCount}
            </Button>
          )}
        </div>
      </CardFooter>
    </Card>
  );
}

function TaskRunningStatus({ taskId, loadActivity }: { taskId: string; loadActivity: typeof loadRunHistory }) {
  const { runs, error } = useRunHistory(taskId, true, "Running", loadActivity);
  const run = error ? undefined : runs.find(run => run.status === "Running");
  return <AgentStatus status="Running" variant="badge" runningStartedAt={run?.startedAt ?? null} />;
}
