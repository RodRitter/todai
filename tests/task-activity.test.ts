import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { RunHistoryEntry } from "../src/domain/execution.ts";
import { activitySummary } from "../src/domain/activity-summary.ts";

const source = fileURLToPath(new URL("../src/components/tasks/task-comments.tsx", import.meta.url));
// Replace only the network hook. Exercise the actual Activity tree and shared UI components.
const { outputFiles } = await import("esbuild").then(({ build }) => build({
  entryPoints: [source], bundle: true, packages: "external", platform: "node", format: "cjs", write: false,
  plugins: [{ name: "recorded-activity", setup(build) {
    build.onLoad({ filter: /use-run-history\.ts$/ }, () => ({ contents: 'export const loadRunHistory = () => {}; export const useRunHistory = () => require("activity-test-data");', loader: "ts" }));
  } }],
}));
const loaded = { exports: {} as { TaskComments: ComponentType<Record<string, unknown>> } };
const require = createRequire(import.meta.url);
const recorded = { runs: [] as RunHistoryEntry[], error: false, retry: () => {} };
new Function("require", "module", "exports", outputFiles![0].text)((id: string) => id === "activity-test-data" ? recorded : require(id), loaded, loaded.exports);
const steps = [
  { id: "memory", title: "Checking memories for sign-in", status: "complete" as const, createdAt: "", updatedAt: "" },
  { id: "worktree", title: "Creating a worktree", status: "complete" as const, createdAt: "", updatedAt: "" },
  { id: "test", title: "npm test -- --runInBand", detail: "Secret raw CLI output", status: "running" as const, createdAt: "", updatedAt: "" },
];
const run: RunHistoryEntry = { id: "run", agentName: "Builder", status: "Running", activity: steps, createdAt: "", startedAt: null, finishedAt: null, summary: null };

test("live Activity keeps commands collapsed without run history", () => {
  recorded.runs = [run];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, { taskId: "task", agentStatus: "Running" }));
  assert.match(html, /Builder is working/);
  assert.equal((html.match(/animate-spin motion-reduce:animate-none/g) ?? []).length, 1);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Running tests|Checked memories|Created a worktree/);
  assert.doesNotMatch(html, /Run history/);
  assert.doesNotMatch(html, /npm test|runInBand|Secret raw/);
});

test("completed execution is collapsed below the comment header and above its body", () => {
  recorded.runs = [{ ...run, status: "Complete", activity: steps.map(step => ({ ...step, status: "complete" })) }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Complete", comments: [{ id: "comment", taskId: "task", runId: "run", authorName: "Builder", body: "The page is ready.", createdAt: "2026-11-24T10:00:00Z" }],
  }));
  assert.match(html, /aria-expanded="false"[^>]*>[\s\S]*?3 steps/);
  assert.ok(html.indexOf('data-slot="message-header"') < html.indexOf("3 steps"));
  assert.ok(html.indexOf("3 steps") < html.indexOf("The page is ready."));
  assert.doesNotMatch(html, /Run history/);
  assert.doesNotMatch(html, /npm test|Secret raw/);
});

test("operation summaries do not mistake search arguments for commands", () => {
  assert.equal(activitySummary({ id: "a", title: "rg typecheck src", status: "running" }), "Searching files for typecheck");
  assert.equal(activitySummary({ id: "a", title: "Read: src/test.ts", status: "running" }), "Reading `src/test.ts`");
  assert.equal(activitySummary({ id: "a", title: "npm test", status: "error" }), "Failed to run tests");
});

test("live and completed activity defer closed steps", () => {
  const activity = Array.from({ length: 17 }, (_, index) => ({ ...steps[0], id: `step-${index}`, title: `Read: file-${index}.md` }));
  recorded.runs = [{ ...run, activity }];
  const live = renderToStaticMarkup(createElement(loaded.exports.TaskComments, { taskId: "task", agentStatus: "Running" }));
  assert.doesNotMatch(live, /file-\d+\.md/);
  recorded.runs = [{ ...run, status: "Complete", activity }];
  const finished = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Complete", comments: [{ id: "final", taskId: "task", runId: "run", authorName: "Builder", body: "Done.", createdAt: "2026-11-24T10:00:00Z" }],
  }));
  assert.match(finished, /17 steps/);
  assert.doesNotMatch(finished, /file-\d+\.md/);
  assert.doesNotMatch(finished, /\+ more/);
});

test("file and tool summaries identify their subject and use the recorded status", () => {
  assert.equal(activitySummary({ id: "a", title: "my_tool", toolName: "my_tool", status: "complete" }), "Used `my_tool` tool");
  assert.equal(activitySummary({ id: "a", title: "my_tool", toolName: "my_tool", status: "error" }), "Failed to use `my_tool` tool");
  assert.equal(activitySummary({ id: "a", title: "cua_repl: js", toolName: "js", status: "error" }), "Failed to use `cua_repl.js` tool");
  assert.equal(activitySummary({ id: "a", title: "node_repl: js", status: "error" }), "Failed to use `node_repl.js` tool");
  assert.equal(activitySummary({ id: "a", title: 'cat "my file.md"', status: "running" }), "Reading `my file.md`");
  assert.equal(activitySummary({ id: "a", title: "sed -n '1,20p' src/app.ts", status: "complete" }), "Read `src/app.ts`");
  assert.equal(activitySummary({ id: "a", title: "cat a.md b.md; npm test", status: "running" }), "Reading `a.md`, `b.md`");
  assert.equal(activitySummary({ id: "a", title: "Read", filePath: "myfile.md", status: "error" }), "Failed to read `myfile.md`");
});

test("completed comments show the recorded final duration next to the step count", () => {
  recorded.runs = [{ ...run, status: "Complete", startedAt: "2026-11-24T10:00:00Z", finishedAt: "2026-11-24T10:01:23Z" }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Complete", comments: [{ id: "timed", taskId: "task", runId: "run", authorName: "Builder", body: "Done.", createdAt: "2026-11-24T10:01:23Z" }],
  }));
  assert.match(html, /dateTime="PT83S"/i);
  assert.match(html, /aria-label="Duration: 1m 23s"/);
  assert.ok(html.indexOf("3 steps") < html.indexOf("Duration: 1m 23s"));
});


test("reply activity appears once in its thread and disappears when complete", () => {
  const comments = [
    { id: "root", taskId: "task", authorName: "Builder", body: "Review this.", createdAt: "2026-11-24T10:00:00Z" },
    { id: "reply", taskId: "task", parentCommentId: "root", authorName: "Human", body: "Update this.", createdAt: "2026-11-24T10:01:00Z" },
    { id: "other", taskId: "task", authorName: "Builder", body: "Other thread.", createdAt: "2026-11-24T09:00:00Z" },
    { id: "other-reply", taskId: "task", parentCommentId: "other", authorName: "Human", body: "Thanks.", createdAt: "2026-11-24T09:01:00Z" },
  ];
  const render = () => renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", comments, onPostComment: async () => {}, embedded: true,
  }));
  for (const status of ["Running", "Queued"] as const) {
    recorded.runs = [{ ...run, status, commentId: "reply" }];
    const html = render();
    assert.equal((html.match(/Builder is (working|queued)/g) ?? []).length, 1);
    const first = html.indexOf("Builder is ");
    assert.ok(first > html.indexOf('id="comment-root"'));
    assert.ok(first < html.indexOf('data-slot="conversation-composer"'));
  }
  recorded.runs = [{ ...run, commentId: "root" }];
  assert.equal((render().match(/Builder is working/g) ?? []).length, 1);
  recorded.runs = [{ ...run, status: "Complete", commentId: "reply" }];
  assert.doesNotMatch(render(), /Builder is working/);
});

test("a newly queued reply shows activity before reply run history is available", () => {
  recorded.runs = [];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Queued", onPostComment: async () => {},
    comments: [
      { id: "root", taskId: "task", authorName: "Builder", body: "Review this.", createdAt: "2026-11-24T10:00:00Z" },
      { id: "reply", taskId: "task", parentCommentId: "root", authorName: "Human", body: "Update this.", createdAt: "2026-11-24T10:01:00Z" },
    ],
  }));
  const reply = html.slice(html.indexOf('data-slot="message-reply-composer"'), html.indexOf('data-slot="conversation-composer"'));
  assert.match(reply, /Agent is queued/);
});


test("a progress comment owns one live trace and its goals during recovery", () => {
  recorded.runs = [{ ...run, id: "recovery", progressId: "work", progressCommentId: "comment", goals: [{ id: "inspect", title: "Inspect files", status: "complete" }] }, { ...run, status: "Failed" }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Running", onPostComment: async () => {},
    comments: [{ id: "comment", taskId: "task", runId: "run", authorName: "Builder", body: "Inspection passed.", createdAt: "2026-11-24T10:00:00Z" }],
  }));
  assert.equal((html.match(/Builder is working/g) ?? []).length, 1);
  assert.equal((html.match(/Goals: 1 of 1 complete/g) ?? []).length, 1);
  assert.ok(html.indexOf("Builder is working") > html.indexOf('data-slot="message-header"'));
  assert.ok(html.indexOf("Goals: 1 of 1 complete") < html.indexOf("Inspection passed."));
  assert.doesNotMatch(html, /Run history|3 steps/);
});

test("a failed progress comment offers Resume without a history panel", () => {
  recorded.runs = [{ ...run, status: "Failed", canResume: true, summary: "Connection lost.", progressCommentId: "comment" }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Failed", onResume: async () => {},
    comments: [{ id: "comment", taskId: "task", runId: "run", authorName: "Builder", body: "Inspection passed.", createdAt: "2026-11-24T10:00:00Z" }],
  }));
  assert.match(html, />Resume</);
  assert.match(html, /Connection lost/);
  assert.ok(html.indexOf(">Resume<") < html.indexOf("Inspection passed."));
  assert.doesNotMatch(html, /Run history/);
});


test("a nested feedback answer has only one active agent trace", () => {
  recorded.runs = [{ ...run, commentId: "answer" }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Running", onPostComment: async () => {}, comments: [
      { id: "root", taskId: "task", authorName: "Builder", body: "Initial result.", createdAt: "2026-11-24T10:00:00Z" },
      { id: "feedback", taskId: "task", parentCommentId: "root", authorName: "Builder", body: "Approve?", feedbackStatus: "answered", createdAt: "2026-11-24T10:01:00Z" },
      { id: "answer", taskId: "task", parentCommentId: "feedback", authorRole: "human", authorName: "Human", body: "Approved", createdAt: "2026-11-24T10:02:00Z" },
    ],
  }));
  assert.equal((html.match(/Builder is working/g) ?? []).length, 1);
  assert.ok(html.indexOf("Builder is working") > html.indexOf('id="comment-feedback"'));
  assert.doesNotMatch(html, /Run history/);
});

test("stopped placeholders offer message actions and resume", () => {
  recorded.runs = [{ ...run, status: "Stopped", canResume: true }];
  const html = renderToStaticMarkup(createElement(loaded.exports.TaskComments, {
    taskId: "task", agentStatus: "Stopped", onDeleteComment: async () => {}, onResume: async () => {},
  }));
  assert.match(html, /Message actions/);
  assert.match(html, /Resume/);
});
