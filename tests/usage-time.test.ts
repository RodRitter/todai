import assert from "node:assert/strict";
import { test } from "node:test";
import { dimensionUsage, usageTotals, type UsageCall } from "../src/domain/usage.ts";
import { formatUsageDuration } from "../src/lib/usage-format.ts";

const call: UsageCall = {
  id: "one", agentName: "Builder", model: "test", effort: null, kind: "workflow",
  context: { agentId: "builder", boardId: null, boardName: null, column: null },
  startedAt: "2026-11-23T10:00:00Z", finishedAt: "2026-11-23T10:01:00Z",
  outcome: "Complete", complete: false, tokens: null, credits: null, rate: null,
};

test("time includes overlapping, failed, and running calls independently of tokens", () => {
  const calls: UsageCall[] = [call, { ...call, id: "failed", outcome: "Failed" },
    { ...call, id: "running", outcome: "Running", finishedAt: null, context: { ...call.context!, agentId: "other" } }];
  const now = Date.parse("2026-11-23T10:02:00Z");
  const totals = usageTotals(calls, now);
  assert.equal(totals.durationMs, 240000);
  assert.equal(totals.timed, 3);
  const agents = dimensionUsage(calls, now).agent;
  assert.equal(agents.length, 2);
  assert.equal(agents.reduce((sum, agent) => sum + agent.totals.durationMs, 0), totals.durationMs);
  assert.equal(usageTotals([calls[2]], now + 3000).durationMs, 123000);
});

test("invalid or missing time stays unknown and empty usage has zero time", () => {
  const totals = usageTotals([call, { ...call, finishedAt: null }, { ...call, startedAt: "invalid" },
    { ...call, finishedAt: "2026-11-23T09:00:00Z" }]);
  assert.equal(totals.durationMs, 60000);
  assert.equal(totals.timed, 1);
  assert.equal(usageTotals([]).durationMs, 0);
  assert.equal(usageTotals([{ ...call, finishedAt: call.startedAt }]).timed, 1);
});

test("duration formatting preserves seconds and supports long totals", () => {
  for (const [duration, expected] of [[0, "0s"], [500, "<1s"], [59000, "59s"], [61000, "1m 1s"], [90061000, "25h 1m 1s"]] as const) {
    assert.equal(formatUsageDuration(duration), expected);
  }
});
