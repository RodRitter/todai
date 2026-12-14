import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { TaskStore } from "./task-store.ts";

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "todai-progress-"));
  const path = join(directory, "tasks.sqlite");
  const store = new TaskStore(path);
  store.setWorkspacePath(directory);
  store.saveAgent({ id: "builder", name: "Builder", tool: "codex", model: "test", effort: "high", instructions: "Build", permissions: "workspace-write" });
  store.assignColumnAgent({ column: "In progress", agentId: "builder" });
  store.save({ id: "task", title: "Build", description: "", status: "In progress", autoRun: true });
  return { store, path, directory, close() { store.close(); rmSync(directory, { recursive: true, force: true }); } };
}

test("partial updates survive reopening and final output replaces the same comment", () => {
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    const first = f.store.updateProgress(run.id, { revision: 0, body: "Inspection started.", goals: [{ id: "inspect", title: "Inspect the files", status: "in_progress" }] });
    const comment = f.store.list()[0].comments![0];
    f.store.addComment({ id: "reply", taskId: "task", parentCommentId: comment.id, authorName: "Human", body: "Keep the result.", createdAt: new Date().toISOString() });
    f.store.updateProgress(run.id, { revision: first.revision, body: "Inspection passed.", goals: [{ id: "inspect", title: "Inspect the files", status: "complete" }], recoverySummary: "Files inspected. No edits yet.", nextAction: "Apply the repair." });
    const reopened = new TaskStore(f.path);
    try {
      assert.equal(reopened.getProgress(run.id).goals[0].status, "complete");
      assert.equal(reopened.getProgress(run.id).nextAction, "Apply the repair.");
      assert.equal(reopened.list()[0].comments![0].id, comment.id);
    } finally { reopened.close(); }
    f.store.finishRun(run.id, "Complete", "Repair complete.");
    const comments = f.store.list()[0].comments!;
    assert.equal(comments.length, 2);
    assert.equal(comments[0].id, comment.id);
    assert.equal(comments[0].createdAt, comment.createdAt);
    assert.equal(comments[0].body, "Repair complete.");
    assert.ok(comments[0].updatedAt);
    assert.equal(comments[1].parentCommentId, comment.id);
  } finally { f.close(); }
});

test("Resume keeps saved work and starts a linked attempt with current permissions", () => {
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    f.store.recordActivity(run.id, { id: "check", title: "Inspect files", status: "complete", detail: "No edits yet." });
    f.store.updateProgress(run.id, { revision: 0, body: "Inspection passed.", goals: [{ id: "inspect", title: "Inspect files", status: "complete" }], recoverySummary: "No edits yet.", nextAction: "Apply the repair." });
    f.store.finishRun(run.id, "Failed", "Connection lost.");
    f.store.saveAgent({ ...run.profile, permissions: "read-only", requireApprovalBeforeEdits: true });
    assert.equal(f.store.resumeTask("task", run.id).agentStatus, "Queued");
    assert.throws(() => f.store.resumeTask("task", run.id), /queued|latest/);
    const resumed = f.store.claimRun()!;
    assert.equal(resumed.resumedFromRunId, run.id);
    assert.equal(resumed.profile.permissions, "read-only");
    assert.equal(resumed.profile.requireApprovalBeforeEdits, true);
    assert.equal(f.store.getProgress(resumed.id).goals[0].status, "complete");
    f.store.updateProgress(resumed.id, { revision: 1, body: "Repair started." });
    assert.equal(f.store.getProgress(run.id).body, "Inspection passed.");
    f.store.finishRun(resumed.id, "Complete", "Repair passed.");
    assert.equal(f.store.list()[0].comments!.length, 1);
    assert.equal(f.store.list()[0].comments![0].runId, resumed.id);
    assert.equal(f.store.history()[0].status, "Failed");
    assert.throws(() => f.store.resumeTask("task", run.id), /latest/);
  } finally { f.close(); }
});

test("feedback preserves the progress comment and checklist across its answer", () => {
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    f.store.updateProgress(run.id, { revision: 0, body: "Inspection passed.", goals: [{ id: "inspect", title: "Inspect files", status: "complete" }] });
    const commentId = f.store.getProgress(run.id).commentId;
    f.store.finishRun(run.id, "Waiting", "Apply the repair?", "Apply it.", undefined, [], "approval");
    const feedback = f.store.list()[0].comments!.find(comment => comment.feedbackStatus === "pending")!;
    assert.equal(feedback.id, commentId);
    assert.equal(f.store.list()[0].comments!.length, 1);
    f.store.answerFeedback("task", feedback.id, "Approved");
    const next = f.store.claimRun()!;
    assert.equal(f.store.getProgress(next.id).commentId, commentId);
    assert.equal(f.store.getProgress(next.id).goals[0].status, "complete");
    f.store.finishRun(next.id, "Complete", "Repair passed.");
    const comments = f.store.list()[0].comments!;
    assert.equal(comments.length, 2);
    assert.equal(comments.find(comment => comment.id === commentId)!.body, "Repair passed.");
    assert.equal(comments.find(comment => comment.id === commentId)!.feedbackStatus, null);
    assert.equal(comments[1].body, "> Apply the repair?\n> \n> Apply it.\n\nApproved");
    assert.equal(comments[1].parentCommentId, commentId);
  } finally { f.close(); }
});

test("expired updates and changed recovery context cannot modify saved progress", () => {
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    f.store.updateProgress(run.id, { revision: 0, body: "Saved." });
    f.store.stopTask("task");
    assert.throws(() => f.store.updateProgress(run.id, { revision: 1, body: "Late update" }), /expired/);
    f.store.finishRun(run.id, "Stopped", "Stopped.");
    assert.equal(f.store.list()[0].comments![0].body, "Saved.");
    f.store.save({ ...f.store.list()[0], status: "In review", autoRun: false });
    assert.throws(() => f.store.resumeTask("task", run.id), /column changed/);
    const other = f.store.createWorkspace("Other", f.directory);
    const foreign = new TaskStore(f.path, other.id);
    try {
      assert.throws(() => foreign.getProgress(run.id), /workspace/);
      assert.throws(() => foreign.updateProgress(run.id, { revision: 1, body: "Wrong" }), /workspace/);
      assert.throws(() => foreign.resumeTask("task", run.id), /workspace/);
    } finally { foreign.close(); }
  } finally { f.close(); }
});

test("invalid artifact references roll back the entire progress update", async () => {
  const { ArtifactStore } = await import("./artifact-store.ts");
  const f = fixture();
  const library = new ArtifactStore(f.path, f.store.workspaceId);
  try {
    const run = f.store.claimRun()!;
    const artifact = library.create({ title: "Report", type: "text", content: "Evidence", creator: "Builder" });
    f.store.updateProgress(run.id, { revision: 0, body: `[Report](#artifact/${artifact.id})`, goals: [{ id: "verify", title: "Verify the result", status: "pending" }] });
    assert.throws(() => f.store.updateProgress(run.id, { revision: 1, body: "[Missing](#artifact/missing)", goals: [{ id: "verify", title: "Verify the result", status: "complete" }] }), /Artifact/);
    assert.equal(f.store.getProgress(run.id).revision, 1);
    assert.equal(f.store.getProgress(run.id).goals[0].status, "pending");
    assert.equal(f.store.list()[0].comments![0].artifacts![0].artifactId, artifact.id);
    f.store.updateProgress(run.id, { revision: 1, body: "No report reference." });
    assert.equal(f.store.list()[0].comments![0].artifacts, undefined);
    assert.equal(library.read(artifact.id).title, "Report");
  } finally { library.close(); f.close(); }
});

test("recovery supplies the previous failure, saved goals, and recorded activity to the agent", async () => {
  const { ExecutionService } = await import("./execution-service.ts");
  const { agentPrompt } = await import("./agent-prompt.ts");
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    f.store.updateProgress(run.id, { revision: 0, body: "Files checked.", goals: [{ id: "check", title: "Check files", status: "complete" }], nextAction: "Repair the file." });
    f.store.recordActivity(run.id, { id: "check", title: "Check files", status: "complete", detail: "Files are unchanged." });
    f.store.finishRun(run.id, "Failed", "Connection lost.");
    f.store.resumeTask("task", run.id);
    let prompt = "";
    await new ExecutionService(f.store, async request => {
      prompt = agentPrompt(request);
      return "Repair complete.";
    }).drain();
    assert.equal(f.store.history().at(-1)!.status, "Complete");
    assert.match(prompt, /Connection lost/);
    assert.match(prompt, /Files are unchanged/);
    assert.match(prompt, /Repair the file/);
    assert.match(prompt, /Verify uncertain results before repeating an operation/);
    assert.match(prompt, /"status":"complete"/);
    assert.equal(f.store.list()[0].comments!.length, 1);
  } finally { f.close(); }
});

test("application restart marks an abandoned attempt interrupted and preserves its checkpoint", async () => {
  const { execFileSync } = await import("node:child_process");
  const { ExecutionService } = await import("./execution-service.ts");
  const f = fixture();
  try {
    execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `
      import { TaskStore } from ${JSON.stringify(new URL("./task-store.ts", import.meta.url).href)};
      const store = new TaskStore(${JSON.stringify(f.path)});
      const run = store.claimRun();
      store.updateProgress(run.id, { revision: 0, body: "Inspection saved.", goals: [{ id: "inspect", title: "Inspect files", status: "complete" }] });
      store.close();
    `], { stdio: "pipe" });
    const abandoned = f.store.history()[0];
    await new ExecutionService(f.store, async () => { throw new Error("Must not restart automatically"); }).drain();
    assert.equal(f.store.history()[0].status, "Interrupted");
    assert.equal(f.store.list()[0].comments!.length, 1);
    assert.equal(f.store.list()[0].comments![0].body, "Inspection saved.");
    f.store.resumeTask("task", abandoned.id);
    const resumed = f.store.claimRun()!;
    assert.equal(f.store.getProgress(resumed.id).goals[0].status, "complete");
  } finally { f.close(); }
});

test("queued recovery applies permission changes before the attempt starts", () => {
  const f = fixture();
  try {
    const first = f.store.claimRun()!;
    f.store.finishRun(first.id, "Failed", "Disconnected");
    f.store.resumeTask("task", first.id);
    f.store.saveAgent({ ...first.profile, permissions: "read-only", requireApprovalBeforeEdits: true });
    const resumed = f.store.claimRun()!;
    assert.equal(resumed.profile.permissions, "read-only");
    assert.equal(resumed.profile.requireApprovalBeforeEdits, true);
    assert.equal(f.store.history().at(-1)!.profile.permissions, "read-only");
  } finally { f.close(); }
});

test("repeated feedback keeps questions with their answers in one progress thread", () => {
  const f = fixture();
  try {
    const first = f.store.claimRun()!;
    f.store.finishRun(first.id, "Waiting", "Apply the repair?", "Apply it.", undefined, [], "approval");
    const original = f.store.list()[0].comments![0];
    f.store.answerFeedback("task", original.id, "Rejected");
    const next = f.store.claimRun()!;
    f.store.updateProgress(next.id, { revision: f.store.getProgress(next.id).revision, body: "The proposal was rejected." });
    assert.equal(f.store.list()[0].comments![0].feedbackStatus, null);
    f.store.finishRun(next.id, "Waiting", "Set the scope.", "Keep it small.", undefined, [], "questionnaire", [
      { question: "Which **files**?\n\n- UI\n- Server" }, { question: "Which tests?", recommendation: "Run unit tests." },
    ]);
    assert.throws(() => f.store.answerFeedback("task", original.id, '["UI", ""]'), /Answer each question/);
    f.store.answerFeedback("task", original.id, '["UI", "Unit tests"]');
    const final = f.store.claimRun()!;
    f.store.finishRun(final.id, "Complete", "Work complete.");
    const comments = f.store.list()[0].comments!;
    assert.equal(comments.length, 3);
    assert.equal(comments[0].id, original.id);
    assert.equal(comments[0].createdAt, original.createdAt);
    assert.equal(comments[0].recommendation, null);
    assert.equal(comments[0].questions, undefined);
    assert.equal(comments[1].body, "> Apply the repair?\n> \n> Apply it.\n\nRejected");
    assert.equal(comments[2].body, "> Which **files**?\n> \n> - UI\n> - Server\n\nUI\n\n> Which tests?\n> \n> Run unit tests.\n\nUnit tests");
    assert.ok(comments.slice(1).every(comment => comment.parentCommentId === original.id));
  } finally { f.close(); }
});

test("a stopped message can be deleted before its first update and a fresh run can start", () => {
  const f = fixture();
  try {
    const run = f.store.claimRun()!;
    assert.throws(() => f.store.deleteComment("task", `progress:${run.id}`), /Stop the agent/);
    f.store.stopTask("task");
    f.store.finishRun(run.id, "Stopped", "Stopped.");
    assert.equal(f.store.resumeReason(run.id), undefined);
    assert.equal(f.store.deleteComment("task", `progress:${run.id}`).comments!.length, 0);
    const reopened = new TaskStore(f.path);
    try {
      assert.match(reopened.resumeReason(run.id)!, /deleted/);
      assert.throws(() => reopened.resumeTask("task", run.id), /deleted/);
      assert.equal(reopened.runTask("task").agentStatus, "Queued");
      assert.notEqual(reopened.claimRun()!.id, run.id);
    } finally { reopened.close(); }
  } finally { f.close(); }
});

test("deleting saved progress prevents recovery across all attempts", () => {
  const f = fixture();
  try {
    const first = f.store.claimRun()!;
    const progress = f.store.updateProgress(first.id, { revision: 0, body: "Saved work." });
    f.store.finishRun(first.id, "Failed", "Connection lost.");
    f.store.resumeTask("task", first.id);
    const resumed = f.store.claimRun()!;
    f.store.stopTask("task");
    f.store.finishRun(resumed.id, "Stopped", "Stopped.");
    f.store.deleteComment("task", progress.commentId!);
    for (const run of [first, resumed]) assert.equal(f.store.getProgress(run.id).commentDeleted, true);
    assert.match(f.store.resumeReason(resumed.id)!, /deleted/);
    assert.equal(f.store.list()[0].comments!.length, 0);
  } finally { f.close(); }
});

test("a recovery stopped before any update can delete its displayed placeholder", () => {
  const f = fixture();
  try {
    const first = f.store.claimRun()!;
    f.store.stopTask("task");
    f.store.finishRun(first.id, "Stopped", "Stopped.");
    f.store.resumeTask("task", first.id);
    const resumed = f.store.claimRun()!;
    f.store.stopTask("task");
    f.store.finishRun(resumed.id, "Stopped", "Stopped.");
    f.store.deleteComment("task", `progress:${resumed.id}`);
    assert.match(f.store.resumeReason(resumed.id)!, /deleted/);
  } finally { f.close(); }
});
