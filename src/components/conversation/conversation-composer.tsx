import type { ComponentProps, ReactNode } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export function ConversationComposer({ variant = "inline", className, children, activityActions, activity, ...props }: ComponentProps<"div"> & { variant?: "inline" | "fixed"; activityActions?: ReactNode; activity?: ReactNode }) {
  return <div data-slot="conversation-composer" data-variant={variant} className={cn(
    "relative min-w-0 shrink-0",
    variant === "fixed" && "z-10 bg-background pt-2",
    className,
  )} {...props}>
    {(activity || activityActions) && <div data-slot="conversation-activity-row" className="mb-2 flex items-start gap-2">
      {activity && <ScrollArea className="min-w-0 max-h-48 flex-1" aria-label="Current agent activity">{activity}</ScrollArea>}
      {activityActions && <div data-slot="conversation-scroll-controls" className="ml-auto flex shrink-0 gap-1">{activityActions}</div>}
    </div>}
    {children}
  </div>;
}
