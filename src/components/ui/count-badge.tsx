import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function CountBadge({ count, icon, variant = "default" }: { count: number | string; icon?: ReactNode; variant?: "default" | "navigation" }) {
  return <span aria-hidden={variant === "navigation" ? true : undefined} className={cn(
    "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-medium text-secondary-foreground tabular-nums",
    icon && "max-w-full gap-1 [&>svg]:size-3 [&>svg]:shrink-0",
    variant === "navigation" && "absolute -right-2 -top-1 h-4 min-w-4 px-1 text-[10px] md:static md:ml-auto md:h-5 md:min-w-5 md:px-1.5 md:text-xs",
  )}>{icon}{variant === "navigation" && typeof count === "number" && count > 99
    ? <><span className="md:hidden">99+</span><span className="hidden md:inline">{count}</span></>
    : icon ? <span className="truncate">{count}</span> : count}</span>;
}
