export type TokenUsage = {
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  reasoning_output_tokens?: number;
};
export type UsageKind = "workflow" | "reply" | "chat" | "background";
export const usageLabels: Record<UsageKind, string> = { workflow: "Workflow", reply: "Replies", chat: "Chat", background: "Background checks" };
export type CreditRate = { version: string; source: string; input: number; cached: number; output: number };
export type UsageCall = {
  context?: { boardId: string | null; boardName: string | null; column: string | null; agentId: string | null };
  id: string; agentName: string; model: string; effort: string | null; kind: UsageKind;
  startedAt: string; finishedAt: string | null;
  outcome: "Running" | "Complete" | "Failed" | "Interrupted";
  complete: boolean; tokens: TokenUsage | null; rate: CreditRate | null; credits: number | null;
};
export type UsageTotals = { durationMs: number; timed: number; calls: number; measured: number; priced: number; tokens: number; uncachedInput: number; cachedInput: number; output: number; credits: number; unknown: number; unpriced: number; pending: number };
export type TaskUsage = { trackingSince: string; totals: UsageTotals; groups: Record<UsageKind, UsageTotals>; models: ModelUsage[]; dimensions: Record<UsageDimension, DimensionUsage[]>; calls: UsageCall[] };
function callDuration(call: UsageCall, now: number): number | null {
  const start = Date.parse(call.startedAt);
  const end = call.finishedAt ? Date.parse(call.finishedAt) : call.outcome === "Running" ? now : NaN;
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? end - start : null;
}
export function usageTotals(calls: UsageCall[], now = Date.now()): UsageTotals {
  return calls.reduce((sum, call) => ({ durationMs: sum.durationMs + (callDuration(call, now) ?? 0), timed: sum.timed + Number(callDuration(call, now) !== null), calls: sum.calls + 1, measured: sum.measured + Number(call.tokens !== null), priced: sum.priced + Number(call.credits !== null),
    tokens: sum.tokens + (call.tokens ? call.tokens.input_tokens + call.tokens.output_tokens : 0),
    uncachedInput: sum.uncachedInput + (call.tokens ? call.tokens.input_tokens - call.tokens.cached_input_tokens : 0),
    cachedInput: sum.cachedInput + (call.tokens?.cached_input_tokens ?? 0), output: sum.output + (call.tokens?.output_tokens ?? 0),
    credits: sum.credits + (call.credits ?? 0), unknown: sum.unknown + Number(!call.complete && call.outcome !== "Running"),
    unpriced: sum.unpriced + Number(!!call.tokens && !call.rate), pending: sum.pending + Number(call.outcome === "Running"),
  }), { durationMs: 0, timed: 0, calls: 0, measured: 0, priced: 0, tokens: 0, uncachedInput: 0, cachedInput: 0, output: 0, credits: 0, unknown: 0, unpriced: 0, pending: 0 });
}

export type TaskUsageOverview = Omit<TaskUsage, "calls">;

export type ModelUsage = { model: string; effort: string | null; totals: UsageTotals };
export function modelUsage(calls: UsageCall[], now = Date.now()): ModelUsage[] {
  const groups = new Map<string, UsageCall[]>();
  for (const call of calls) {
    const key = JSON.stringify([call.model, call.effort]);
    const group = groups.get(key) ?? [];
    group.push(call);
    groups.set(key, group);
  }
  return [...groups.values()].map(group => ({ model: group[0].model, effort: group[0].effort, totals: usageTotals(group, now) }))
    .sort((a, b) => a.model.localeCompare(b.model) || (a.effort ?? "").localeCompare(b.effort ?? ""));
}

export type WorkspaceCredits = {
  trackedCredits?: number; taskCredits?: number; creditLimit?: number;
  credits: number; calls: number; priced: number; measured: number;
  breakdown: Record<"uncachedInput" | "cachedInput" | "output", { tokens: number; credits: number }>;
};

export type TaskCreditUsage = Pick<UsageTotals, "credits" | "calls" | "priced" | "pending">;

export type UsageDimension = "board" | "column" | "agent";
export type DimensionUsage = { key: string; label: string; totals: UsageTotals };
export function dimensionUsage(calls: UsageCall[], now = Date.now()): Record<UsageDimension, DimensionUsage[]> {
  function groupBy(dimension: UsageDimension): DimensionUsage[] {
    const groups = new Map<string, { label: string; calls: UsageCall[] }>();
    for (const call of calls) {
      const context = call.context;
      const board = context?.boardName ?? "Unknown board";
      const column = context?.column ?? "Unknown column";
      const key = JSON.stringify(dimension === "board" ? [context?.boardId ?? null]
        : dimension === "column" ? [context?.boardId ?? null, context?.column ?? null]
        : [context?.agentId ?? call.agentName]);
      const label = dimension === "board" ? board : dimension === "column" ? `${board} / ${column}` : call.agentName;
      const group = groups.get(key) ?? { label, calls: [] };
      group.calls.push(call);
      groups.set(key, group);
    }
    return [...groups].map(([key, group]) => ({ key, label: group.label, totals: usageTotals(group.calls, now) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  return { board: groupBy("board"), column: groupBy("column"), agent: groupBy("agent") };
}
