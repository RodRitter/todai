import { cn } from "@/lib/utils";

export function CountBadge({ count, variant = "default" }: { count: number | string; variant?: "default" | "navigation" }) {
  return <span aria-hidden={variant === "navigation" ? true : undefined} className={cn(
    "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-secondary px-1.5 text-xs font-medium text-secondary-foreground tabular-nums",
    variant === "navigation" && "absolute -right-2 -top-1 h-4 min-w-4 px-1 text-[10px] md:static md:ml-auto md:h-5 md:min-w-5 md:px-1.5 md:text-xs",
  )}>{variant === "navigation" && typeof count === "number" && count > 99
    ? <><span className="md:hidden">99+</span><span className="hidden md:inline">{count}</span></>
    : count}</span>;
}
