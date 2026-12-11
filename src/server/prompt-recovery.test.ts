import assert from "node:assert/strict";
import test from "node:test";
import { promptRecovery } from "./prompt-recovery.ts";

test("recovery retains older failures and recent steps without changing stored records", () => {
  const recovery = { runId: "old", status: "Failed", summary: "Verify the change", activity: Array.from({ length: 1000 }, (_, i) => ({
    id: String(i), title: `Command ${i}`, status: i === 0 ? "error" as const : "complete" as const,
    detail: "start" + "\\\"\n".repeat(10_000) + "end", createdAt: "", updatedAt: "",
  })) };
  const result = promptRecovery(recovery);
  assert.equal(result.activity.length, 41);
  assert.equal(result.activity[0].id, "0");
  assert.equal(result.activity.at(-1)?.id, "999");
  assert.equal(result.activityContext.omittedSteps, 959);
  assert.equal(result.summary, recovery.summary);
  assert.ok(JSON.stringify(result).length < 200_000);
  assert.match(result.activity[0].detail!, /^start/);
  assert.match(result.activity[0].detail!, /end$/);
  assert.equal(recovery.activity[0].detail.length, 30_008);
});
