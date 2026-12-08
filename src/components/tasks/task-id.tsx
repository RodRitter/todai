import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { worktreeBadgeColors } from "@/components/ui/worktree-badge-styles";

export function TaskMetadataText({ weight = "medium", variant = "text", ...props }: Omit<ComponentProps<"span">, "className"> & { weight?: "medium" | "normal"; variant?: "text" | "badge" | "worktree" }) {
  return <span className={cn("block text-xs text-muted-foreground tabular-nums", weight === "normal" ? "font-normal" : "font-medium", variant !== "text" && "inline-flex whitespace-nowrap rounded-sm px-1.5 py-0.5", variant === "badge" && "bg-muted", variant === "worktree" && worktreeBadgeColors)} {...props} />;
}

export function TaskId({ number }: { number?: number }) {
  if (number === undefined) return null;
  return <TaskMetadataText>TASK-{number}</TaskMetadataText>;
}
