"use client";

import { FileText, ImageIcon, Info, LoaderCircle, Paperclip } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function AttachmentRow({ name, detail, state = "ready", image = false, note, actions }: {
  name: string; detail?: string; state?: "pending" | "ready" | "unsupported" | "failed";
  image?: boolean; note?: string; actions?: ReactNode;
}) {
  const Icon = state === "pending" ? LoaderCircle : image ? ImageIcon : state === "unsupported" ? Paperclip : FileText;
  return <div className={cn("flex min-w-0 items-center gap-3 rounded-lg border bg-muted/30 px-3 py-2 text-sm", state === "failed" && "border-destructive/50")} aria-busy={state === "pending"}>
    <Icon aria-hidden="true" className={cn("size-4 shrink-0 text-muted-foreground", state === "pending" && "animate-spin motion-reduce:animate-none")} />
    <div className="min-w-0 flex-1">
      <p className="truncate font-medium" title={name}>{name}</p>
      {detail && <p className="text-xs text-muted-foreground" role={state === "pending" ? "status" : undefined}>{detail}</p>}
    </div>
    {(actions || note) && <div className="flex shrink-0 items-center gap-1">{note && <TooltipProvider><Tooltip><TooltipTrigger asChild><Button type="button" size="icon-xs" variant="ghost-muted" aria-label={`Reading details for ${name}`}><Info aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>{note}</TooltipContent></Tooltip></TooltipProvider>}{actions}</div>}
  </div>;
}
