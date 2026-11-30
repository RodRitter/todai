import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { TaskStore } from "./task-store.ts";
import { POST } from "../app/api/refine-text/route.ts";
import { parseTextRefinement } from "./text-refinement.ts";

const input = { title: "Fix the settings menu", draft: "Before. this are unclear. After.", selectedText: "this are unclear." };
test("refinement rejects empty and oversized selections before starting a model", () => {
  for (const value of [null, {}, { ...input, selectedText: " " }, { ...input, draft: "x".repeat(100001) }, { ...input, selectedText: "x".repeat(20001) }])
    assert.throws(() => parseTextRefinement(value));
});

test("refinement uses the small model without tools and returns only replacement text", async () => {
  const directory = mkdtempSync(join(tmpdir(), "todai-refine-test-"));
  const previous = process.env.TODAI_DB_PATH, previousPath = process.env.PATH;
  const capture = join(directory, "capture.json");
  writeFileSync(join(directory, "codex"), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
let input = '';
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  fs.writeFileSync(${JSON.stringify(capture)}, JSON.stringify({ args, input }));
  fs.writeFileSync(args[args.indexOf('--output-last-message') + 1], 'This is clear.');
});
`, { mode: 0o755 });
  process.env.PATH = `${directory}:${previousPath ?? ""}`;
  process.env.TODAI_DB_PATH = join(directory, "tasks.sqlite");
  const store = new TaskStore(process.env.TODAI_DB_PATH);
  const request = (body: unknown, workspace = store.workspaceId) => new Request("http://localhost/api/refine-text", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Todai-Workspace": workspace }, body: JSON.stringify(body),
  });
  try {
    assert.equal((await POST(request(input, ""))).status, 400);
    assert.equal((await POST(request({ ...input, selectedText: "" }))).status, 400);
    const response = await POST(request(input));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text: "This is clear." });
    const call = JSON.parse(readFileSync(capture, "utf8"));
    assert.ok(call.args.includes("gpt-6-luna"));
    assert.ok(call.args.includes('model_reasoning_effort="low"'));
    assert.ok(call.args.includes("mcp_servers={}"));
    assert.ok(call.args.includes("shell_tool"));
    assert.ok(!call.args.some((arg: string) => arg.startsWith("mcp_servers.todai_workspace")));
    assert.deepEqual(JSON.parse(call.input.split("\n\n").at(-1)), input);
    assert.equal(store.usage().workspaceCredits().calls, 1);
  } finally {
    store.close();
    if (previous === undefined) delete process.env.TODAI_DB_PATH; else process.env.TODAI_DB_PATH = previous;
    if (previousPath === undefined) delete process.env.PATH; else process.env.PATH = previousPath;
    rmSync(directory, { recursive: true, force: true });
  }
});
