import assert from "node:assert/strict";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, symlinkSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { ArtifactStore } from "./artifact-store.ts";
import { TaskStore } from "./task-store.ts";
import { WorkspaceChatStore, chatModel } from "./workspace-chat-store.ts";
import { sendWorkspaceChat } from "./workspace-chat-service.ts";
import { callWorkspaceTool, openWorkspaceChatTools, workspaceChatTools } from "./workspace-chat-tools.ts";
import { workspaceChatArgs, workspaceChatPrompt } from "./workspace-chat-runner.ts";
import type { Task } from "../domain/task.ts";

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), "todai-workspace-chat-test-"));
  const path = join(directory, "tasks.sqlite"), tasks = new TaskStore(path), chats = new WorkspaceChatStore(tasks);
  return { directory, path, tasks, chats, close() { chats.close(); tasks.close(); rmSync(directory, { recursive: true, force: true }); } };
}
const model = { tool: "codex", model: "gpt-6.1-sol", effort: "high" };
const profile = { name: "Reviewer", tool: "codex", model: "gpt-6.1-sol", effort: "medium", permissions: "read-only", instructions: "Review tasks." };

test("task updates preserve other fields and reject invalid or foreign tasks", () => {
  const f = fixture();
  try {
    const board = f.tasks.saveBoard("Planning");
    const task = callWorkspaceTool(f.tasks, "create_task", { boardId: board.id, title: "Original", description: "Original scope" }) as Task;
    const renamed = callWorkspaceTool(f.tasks, "task_update", { id: task.id, title: "  Revised  " }) as Task;
    assert.deepEqual(renamed, { ...task, title: "Revised" });
    const described = callWorkspaceTool(f.tasks, "task_update", { id: task.id, description: "## Scope\n\nRevised scope." }) as Task;
    assert.deepEqual(described, { ...renamed, description: "## Scope\n\nRevised scope." });
    const cleared = callWorkspaceTool(f.tasks, "task_update", { id: task.id, title: "Final", description: "" }) as Task;
    assert.deepEqual(cleared, { ...task, title: "Final", description: "" });
    for (const input of [
      { id: task.id }, { id: "missing", title: "Missing" }, { title: "Missing ID" },
      { id: task.id, title: " " }, { id: task.id, description: null },
      { id: task.id, title: "Invalid", status: "Done" },
      { id: task.id, title: "Invalid", boardId: f.tasks.boardId },
      { id: task.id, title: "Invalid", autoRun: true },
    ]) assert.throws(() => callWorkspaceTool(f.tasks, "task_update", input));
    assert.deepEqual(f.tasks.readTask(task.id), cleared);
    assert.deepEqual(f.tasks.history(), []);
    const foreign = f.tasks.createWorkspace("Other", f.directory);
    const other = new TaskStore(f.path, foreign.id);
    try {
      assert.throws(() => callWorkspaceTool(other, "task_update", { id: task.id, title: "Foreign" }));
      assert.deepEqual(other.list(), []);
    } finally { other.close(); }
    assert.match(workspaceChatPrompt(f.chats.create()), /Use task_update/);
  } finally { f.close(); }
});

test("chat exposes task_update through MCP and records the saved update", async () => {
  const f = fixture();
  try {
    const task = callWorkspaceTool(f.tasks, "create_task", { boardId: f.tasks.boardId, title: "Original" }) as Task;
    const response = await sendWorkspaceChat(f.tasks, f.chats, f.chats.create().id, "Rename the task", model, async request => {
      const call = async (method: string, params?: unknown) => (await fetch(request.connection.url, {
        method: "POST", headers: { Authorization: `Bearer ${request.connection.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      })).json();
      const list = await call("tools/list");
      assert.equal(list.result.tools.find((tool: { name: string }) => tool.name === "task_update").annotations.readOnlyHint, false);
      const result = await call("tools/call", { name: "task_update", arguments: { id: task.id, title: "Revised" } });
      assert.equal(result.result.isError, undefined);
      assert.equal(JSON.parse(result.result.content[0].text).title, "Revised");
      return "Updated the task title.";
    });
    assert.equal(f.tasks.readTask(task.id)?.title, "Revised");
    assert.deepEqual(response.activities.map(activity => [activity.name, activity.mutation, activity.status]), [["task_update", true, "complete"]]);
  } finally { f.close(); }
});

test("task creation uses board defaults, validates input, and preserves workspace boundaries", () => {
  const f = fixture();
  try {
    const board = f.tasks.saveBoard("Planning");
    callWorkspaceTool(f.tasks, "update_column", { boardId: board.id, column: "To do", name: "Backlog" });
    const task = callWorkspaceTool(f.tasks, "create_task", { boardId: board.id, title: "  Add search  " }) as Task;
    assert.equal(task.title, "Add search");
    assert.equal(task.boardId, board.id);
    assert.equal(task.status, "Backlog");
    assert.equal(task.description, "");
    assert.equal(task.autoRun, false);
    assert.equal(task.autoWorkflow, false);
    assert.equal(task.agentStatus, "Not started");
    assert.ok(task.taskNumber);
    assert.deepEqual(f.tasks.readTask(task.id), task);
    const second = callWorkspaceTool(f.tasks, "create_task", { boardId: board.id, title: "Add search", description: "## Scope\n\nSearch task titles.", status: "In progress" }) as Task;
    assert.notEqual(second.id, task.id);
    assert.equal(second.description, "## Scope\n\nSearch task titles.");
    assert.equal(second.status, "In progress");
    assert.deepEqual(f.tasks.history(), []);
    const foreign = f.tasks.createWorkspace("Other", f.directory);
    for (const input of [
      { title: "Missing board" },
      { boardId: foreign.id, title: "Foreign board" },
      { boardId: "missing", title: "Missing board" },
      { boardId: board.id, title: " " },
      { boardId: board.id, title: "Invalid column", status: "To do" },
      { boardId: board.id, title: "Invalid description", description: null },
      { boardId: board.id, title: "Overwrite", id: task.id },
      { boardId: board.id, title: "Run", autoRun: true },
    ]) assert.throws(() => callWorkspaceTool(f.tasks, "create_task", input));
    assert.equal(f.tasks.list().length, 2);
    assert.deepEqual(f.tasks.readTask(task.id), task);
    assert.match(workspaceChatPrompt(f.chats.create()), /use create_task/);
  } finally { f.close(); }
});

test("chat creates tasks through MCP and retains saved tasks after a response failure", async () => {
  const f = fixture();
  try {
    const response = await sendWorkspaceChat(f.tasks, f.chats, f.chats.create().id, "Create a search task", model, async request => {
      const call = async (method: string, params?: unknown) => (await fetch(request.connection.url, {
        method: "POST", headers: { Authorization: `Bearer ${request.connection.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      })).json();
      const list = await call("tools/list");
      assert.equal(list.result.tools.find((tool: { name: string }) => tool.name === "create_task").annotations.readOnlyHint, false);
      const result = await call("tools/call", { name: "create_task", arguments: { boardId: f.tasks.boardId, title: "Add search" } });
      assert.equal(result.result.isError, undefined);
      const saved = JSON.parse(result.result.content[0].text);
      assert.equal(f.tasks.readTask(saved.id)?.title, "Add search");
      const invalid = await call("tools/call", { name: "create_task", arguments: { boardId: f.tasks.boardId, title: "" } });
      assert.equal(invalid.result.isError, true);
      throw new Error("Response interrupted.");
    });
    assert.equal(response.error, "Response interrupted.");
    assert.equal(f.tasks.list().length, 1);
    assert.deepEqual(response.activities.map(activity => [activity.name, activity.mutation, activity.status]), [
      ["create_task", true, "complete"], ["create_task", true, "error"],
    ]);
    assert.equal((response.activities[0].result as Task).id, f.tasks.list()[0].id);
  } finally { f.close(); }
});

test("workspace conversations persist models and effort without tasks or custom chat agents", async () => {
  const f = fixture();
  try {
    const before = f.tasks.listAgents(), session = f.chats.create();
    const response = await sendWorkspaceChat(f.tasks, f.chats, session.id, "Explain columns", model, async request => {
      assert.equal(request.kind, "workspace-chat"); assert.equal(request.session.effort, "high");
      request.onUsage({ input_tokens: 1000, cached_input_tokens: 0, output_tokens: 200 });
      return "Columns organize tasks.";
    });
    assert.equal(response.messages.length, 2); assert.equal(response.title, "Explain columns");
    assert.equal(response.messages[1].effort, "high"); assert.equal(response.running, false);
    assert.equal(f.tasks.usage().workspaceCredits().calls, 1); assert.equal(f.tasks.usage().taskCredits().size, 0);
    assert.deepEqual(f.tasks.list(), []); assert.deepEqual(f.tasks.listAgents(), before);
    const reload = new WorkspaceChatStore(f.tasks);
    try { assert.deepEqual(reload.get(session.id), response); } finally { reload.close(); }
    await sendWorkspaceChat(f.tasks, f.chats, session.id, "And boards?", { tool: "claude", model: "sonnet", effort: "max" }, async () => "Boards contain columns.");
    assert.equal(f.chats.get(session.id).effort, "max"); assert.equal(f.chats.get(session.id).messages[1].model, "gpt-6.1-sol");
    assert.notEqual(f.chats.create().id, session.id);
    assert.equal(f.chats.rename(session.id, "Board guide").title, "Board guide");
    f.chats.delete(session.id); assert.throws(() => f.chats.get(session.id), /not found/);
  } finally { f.close(); }
});
test("leases reject duplicates and lifecycle changes; restart recovery and credit limits work", () => {
  const f = fixture();
  try {
    const session = f.chats.create(), { lease } = f.chats.begin(session.id, "Hello", model);
    assert.throws(() => f.chats.begin(session.id, "Again", model), /current response/);
    assert.throws(() => f.chats.delete(session.id), /Wait/);
    assert.throws(() => f.tasks.setWorkspaceArchived(f.tasks.workspaceId, true), /chats/);
    assert.throws(() => f.tasks.setWorkspacePath(f.directory), /chats/);
    const db = new DatabaseSync(f.path);
    db.prepare("UPDATE workspace_chats SET ownerIdentity = 'old-process' WHERE id = ?").run(session.id); db.close();
    const recovered = new WorkspaceChatStore(f.tasks);
    try { assert.equal(recovered.get(session.id).running, false); assert.match(recovered.get(session.id).error!, /interrupted/); } finally { recovered.close(); }
    assert.throws(() => f.chats.assertLease(session.id, lease), /expired/);
    f.tasks.setCreditLimit(1); f.tasks.usage().setTrackedCredits(1);
    assert.throws(() => f.chats.begin(session.id, "Hello", model), /credit limit/);
    assert.throws(() => chatModel({ ...model, effort: "max" }), /effort/);
  } finally { f.close(); }
});
test("management tools preserve validation, updates, assignments and workspace boundaries", () => {
  const f = fixture();
  try {
    const board = callWorkspaceTool(f.tasks, "create_board", { name: "Review" }) as { id: string };
    const agent = callWorkspaceTool(f.tasks, "create_agent", profile) as { id: string };
    assert.equal((callWorkspaceTool(f.tasks, "update_agent", { id: agent.id, name: "QA" }) as { instructions: string }).instructions, profile.instructions);
    callWorkspaceTool(f.tasks, "create_column", { boardId: board.id, name: "QA" });
    callWorkspaceTool(f.tasks, "assign_column_agent", { boardId: board.id, column: "QA", agentId: agent.id });
    callWorkspaceTool(f.tasks, "update_column", { boardId: board.id, column: "QA", name: "Quality", instructions: "Check results", completion: true });
    const columns = callWorkspaceTool(f.tasks, "list_columns", { boardId: board.id }) as { name: string; instructions: string; completion: boolean; agentId: string | null }[];
    assert.deepEqual(columns.at(-1), { name: "Quality", instructions: "Check results", completion: true, agentId: agent.id });
    const order = columns.map(column => column.name).reverse();
    assert.deepEqual((callWorkspaceTool(f.tasks, "reorder_columns", { boardId: board.id, columns: order }) as typeof columns).map(column => column.name), order);
    assert.throws(() => callWorkspaceTool(f.tasks, "reorder_columns", { boardId: board.id, columns: ["Quality"] }), /every existing column/);
    callWorkspaceTool(f.tasks, "assign_column_agent", { boardId: board.id, column: "Quality", agentId: null });
    callWorkspaceTool(f.tasks, "delete_column", { boardId: board.id, column: "Quality" });
    callWorkspaceTool(f.tasks, "rename_board", { boardId: board.id, name: "Delivery" });
    callWorkspaceTool(f.tasks, "delete_agent", { id: agent.id });
    assert.throws(() => callWorkspaceTool(f.tasks, "read_agent", { id: agent.id }), /Choose an agent/);
    assert.throws(() => callWorkspaceTool(f.tasks, "delete_board", { boardId: f.tasks.workspaceId }), /default board/);
    assert.throws(() => callWorkspaceTool(f.tasks, "create_column", { name: "No board" }), /boardId/);
    assert.throws(() => callWorkspaceTool(f.tasks, "create_column", { boardId: board.id, name: "QA", workspaceId: "foreign" }), /Unknown/);
    const foreign = f.tasks.createWorkspace("Other", f.directory);
    assert.throws(() => callWorkspaceTool(f.tasks, "list_columns", { boardId: foreign.id }), /this workspace/);
    const session = f.chats.create(), other = new TaskStore(f.path, foreign.id), otherChats = new WorkspaceChatStore(other);
    try { assert.throws(() => otherChats.get(session.id), /not found/); assert.throws(() => otherChats.rename(session.id, "Stolen"), /not found/); } finally { otherChats.close(); other.close(); }
    callWorkspaceTool(f.tasks, "delete_board", { boardId: board.id });
  } finally { f.close(); }
});
test("MCP requires authentication and active leases; partial changes survive response failures", async () => {
  const f = fixture();
  try {
    const session = f.chats.create(); let url = "", token = "";
    const response = await sendWorkspaceChat(f.tasks, f.chats, session.id, "Create Review", model, async request => {
      ({ url, token } = request.connection);
      const call = async (method: string, params?: unknown, authorization = `Bearer ${token}`) => fetch(url, { method: "POST", headers: { Authorization: authorization, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
      assert.equal((await call("tools/list", undefined, "wrong")).status, 403);
      const list = await (await call("tools/list")).json(); assert.ok(list.result.tools.some((tool: { name: string }) => tool.name === "create_board"));
      assert.equal((await (await call("tools/call", { name: "create_board", arguments: { name: "Review" } })).json()).result.isError, undefined);
      assert.equal((await (await call("tools/call", { name: "delete_board", arguments: { boardId: f.tasks.workspaceId } })).json()).result.isError, true);
      throw new Error("Model disconnected.");
    });
    assert.equal(response.error, "Model disconnected."); assert.equal(response.activities.length, 2);
    assert.equal(response.activities[0].status, "complete"); assert.equal(response.activities[1].status, "error");
    assert.ok(f.tasks.listBoards().some(board => board.name === "Review"));
    await assert.rejects(fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` } }));
    const controller = new AbortController();
    const server = await openWorkspaceChatTools(f.tasks, controller.signal, () => { throw new Error("expired"); }, "turn", () => {});
    try { assert.equal((await fetch(server.connection.url, { method: "POST", headers: { Authorization: `Bearer ${server.connection.token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).status, 400); } finally { server.close(); }
  } finally { f.close(); }
});
test("both runner configurations expose workspace tools and selected model/effort", () => {
  const f = fixture();
  try {
    const session = { ...f.chats.create(), effort: "high" as const }, connection = { url: "http://127.0.0.1:1234/mcp", token: "test-token" };
    const request = { kind: "workspace-chat" as const, session, connection, signal: new AbortController().signal, onUsage: () => {} };
    const codex = workspaceChatArgs(request, "/tmp/isolated", "/tmp/output");
    assert.ok(codex.includes("shell_tool")); assert.ok(codex.includes("mcp_servers={}")); assert.ok(codex.includes("read-only")); assert.ok(codex.includes('model_reasoning_effort="high"'));
    const claude = workspaceChatArgs({ ...request, session: { ...session, tool: "claude", model: "opus" } }, "/tmp/isolated", "/tmp/output");
    assert.equal(claude[claude.indexOf("--tools") + 1], ""); assert.ok(claude.includes("--strict-mcp-config")); assert.ok(claude.includes("mcp__todai_workspace")); assert.ok(claude.includes("opus")); assert.ok(claude.includes("high"));
    assert.match(workspaceChatPrompt(session), /no custom agent role/);
  } finally { f.close(); }
});

test("model and effort changes save before sending and cannot race an active response", () => {
  const f = fixture();
  try {
    const session = f.chats.create();
    const changed = f.chats.setModel(session.id, { tool: "claude", model: "opus", effort: "max" });
    assert.equal(changed.effort, "max"); assert.equal(f.chats.get(session.id).model, "opus");
    const { lease } = f.chats.begin(session.id, "Hello", model);
    assert.throws(() => f.chats.setModel(session.id, model), /Wait/);
    f.chats.finish(session.id, lease, "Hello");
  } finally { f.close(); }
});

test("legacy usage migration preserves task history and permits workspace usage", async () => {
  const { initializeUsageSchema, UsageStore } = await import("./usage-store.ts");
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`PRAGMA foreign_keys = ON;
      CREATE TABLE workspaces (id TEXT PRIMARY KEY);
      CREATE TABLE tasks (id TEXT PRIMARY KEY, workspaceId TEXT, archivedAt TEXT);
      CREATE TABLE runs (id TEXT, workspaceId TEXT, taskId TEXT, profile TEXT, status TEXT, startedAt TEXT);
      CREATE TABLE settings (workspaceId TEXT, key TEXT, value TEXT);
      INSERT INTO workspaces VALUES ('workspace'); INSERT INTO tasks VALUES ('task', 'workspace', NULL);
      CREATE TABLE task_usage (id TEXT PRIMARY KEY, workspaceId TEXT NOT NULL REFERENCES workspaces(id), taskId TEXT NOT NULL REFERENCES tasks(id), runId TEXT,
        agentName TEXT NOT NULL, model TEXT NOT NULL, kind TEXT NOT NULL, startedAt TEXT NOT NULL, finishedAt TEXT,
        outcome TEXT NOT NULL, complete INTEGER NOT NULL DEFAULT 0, tokens TEXT, rate TEXT, credits REAL, ownerPid INTEGER, ownerIdentity TEXT);
      INSERT INTO task_usage (id, workspaceId, taskId, agentName, model, kind, startedAt, outcome, credits) VALUES ('legacy', 'workspace', 'task', 'Agent', 'old-model', 'chat', '2026-01-01', 'Complete', 5);`);
    initializeUsageSchema(db); initializeUsageSchema(db);
    const usage = new UsageStore(db, "workspace");
    usage.beginWorkspaceChat("new", "gpt-6.1-sol", "high"); usage.finish("new", "Complete");
    assert.equal(usage.workspaceCredits().credits, 5); assert.equal(usage.workspaceCredits().calls, 2);
    assert.equal(usage.taskCredits().get("task")!.calls, 1); assert.equal(usage.taskCredits().size, 1);
    assert.equal(db.prepare("SELECT taskId FROM task_usage WHERE id = 'legacy'").get()!.taskId, "task");
  } finally { db.close(); }
});

test("workspace chat HTTP routes enforce ownership and persist titles and selections", async () => {
  const routes = await import("../app/api/workspace-chats/route.ts");
  const f = fixture(), previous = process.env.TODAI_DB_PATH;
  process.env.TODAI_DB_PATH = f.path;
  const request = (method: string, body?: unknown, workspace = f.tasks.workspaceId, query = "") => new Request(`http://localhost/api/workspace-chats${query}`, { method, headers: { "X-Todai-Workspace": workspace, "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  try {
    const created = await routes.POST(request("POST", { action: "create" })); assert.equal(created.status, 201);
    const session = await created.json();
    assert.equal((await (await routes.PATCH(request("PATCH", { id: session.id, title: "Notes" }))).json()).title, "Notes");
    assert.equal((await (await routes.PATCH(request("PATCH", { action: "model", id: session.id, ...model }))).json()).effort, "high");
    const foreign = f.tasks.createWorkspace("Other", f.directory);
    assert.equal((await routes.GET(request("GET", undefined, foreign.id, `?id=${session.id}`))).status, 400);
    assert.equal((await routes.DELETE(request("DELETE", { id: session.id }, foreign.id))).status, 400);
    assert.equal((await routes.GET(new Request("http://localhost/api/workspace-chats"))).status, 400);
    assert.equal((await routes.DELETE(request("DELETE", { id: session.id }))).status, 204);
  } finally { if (previous === undefined) delete process.env.TODAI_DB_PATH; else process.env.TODAI_DB_PATH = previous; f.close(); }
});

test("expired workspace usage recovers before a new chat takes the database lock", () => {
  const f = fixture();
  try {
    const usage = f.tasks.usage(); usage.beginWorkspaceChat("expired", "gpt-6.1-sol", "medium");
    const db = new DatabaseSync(f.path);
    db.prepare("UPDATE task_usage SET startedAt = '2000-01-01T00:00:00Z' WHERE id = 'expired'").run();
    f.tasks.setCreditLimit(100);
    const session = f.chats.create(), { lease } = f.chats.begin(session.id, "Hello", model);
    assert.equal(db.prepare("SELECT outcome FROM task_usage WHERE id = 'expired'").get()!.outcome, "Interrupted");
    f.chats.finish(session.id, lease, "Hello"); db.close();
  } finally { f.close(); }
});


test("inspection tools read project files, tickets, memories, and artifacts within the workspace", () => {
  const f = fixture();
  try {
    const root = join(f.directory, "project"); mkdirSync(root);
    f.tasks.setWorkspacePath(root);
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "example.ts"), "export const greeting = 'hello';\n");
    writeFileSync(join(root, ".env"), "PRIVATE=value");
    writeFileSync(join(f.directory, "outside.txt"), "outside");
    symlinkSync(join(f.directory, "outside.txt"), join(root, "escape.txt"));
    const call = (name: string, args = {}) => callWorkspaceTool(f.tasks, name, args);
    assert.equal((call("read_workspace") as { path: string }).path, root);
    assert.match(JSON.stringify(call("list_project_files")), /src/);
    assert.doesNotMatch(JSON.stringify(call("list_project_files")), /\.env|escape/);
    assert.equal((call("read_project_file", { path: "src/example.ts", limit: 6 }) as { content: string }).content, "export");
    assert.match(JSON.stringify(call("search_project_files", { query: "GREETING" })), /src\/example.ts/);
    assert.equal((call("read_project_file", { path: "src/example.ts", offset: 7, limit: 5 }) as { content: string }).content, "const");
    writeFileSync(join(root, "src", "many.txt"), "needle\n".repeat(101));
    const search = call("search_project_files", { query: "needle", path: "src" }) as { matches: unknown[]; truncated: boolean };
    assert.equal(search.matches.length, 100); assert.equal(search.truncated, true);
    const files = call("list_project_files", { path: "src", limit: 1 }) as { entries: unknown[]; nextOffset: number };
    assert.equal(files.entries.length, 1); assert.equal(files.nextOffset, 1);
    for (const path of ["../outside.txt", "escape.txt", ".env", join(f.directory, "outside.txt")]) {
      assert.throws(() => call("read_project_file", { path }), /project path/);
    }
    assert.throws(() => call("list_project_files", { offset: -1 }), /whole number/);
    assert.throws(() => call("list_tasks", { limit: 0 }), /greater than zero/);
    const task = f.tasks.save({ id: "inspect", title: "Inspect code", description: "Find the greeting", status: "To do" });
    f.tasks.postComment(task.id, "Check the saved evidence.");
    assert.match(JSON.stringify(call("list_tasks", { query: "saved evidence" })), /Inspect code/);
    assert.match(JSON.stringify(call("read_task", { id: task.id })), /Check the saved evidence/);
    f.tasks.changeMemory({ operation: "add", category: "Practices", title: "Project checks", statement: "Read tests.", scope: "Project", source: `#task/${task.id}`, reason: "Confirmed." });
    const artifacts = new ArtifactStore(f.path, f.tasks.workspaceId);
    try {
      const artifact = artifacts.create({ title: "Inspection report", type: "markdown", creator: "Human", content: "Saved inspection evidence" });
      artifacts.linkTask(task.id, artifact.id);
      assert.match(JSON.stringify(call("list_artifacts", { taskId: task.id })), /Inspection report/);
      assert.equal((call("read_artifact", { id: artifact.id, offset: 6, limit: 10 }) as { content: string }).content, "inspection");
      const otherArtifacts = new ArtifactStore(f.path, f.tasks.createWorkspace("Artifact isolation", f.directory).id);
      try {
        const privateArtifact = otherArtifacts.create({ title: "Private", type: "text", creator: "Human", content: "Private content" });
        assert.throws(() => call("read_artifact", { id: privateArtifact.id }));
      } finally { otherArtifacts.close(); }
    } finally { artifacts.close(); }
    const memory = f.tasks.searchMemory().entries[0];
    assert.match(JSON.stringify(call("search_memories", { query: "Project" })), /Project checks/);
    assert.match(JSON.stringify(call("read_memory", { id: memory.id })), /Read tests/);
    assert.ok(call("list_runs", { taskId: task.id }));
    assert.throws(() => call("read_run", { id: "missing" }), /this workspace/);
    const foreign = f.tasks.createWorkspace("Other", f.directory), other = new TaskStore(f.path, foreign.id);
    try {
      const privateTask = other.save({ id: "private", title: "Private", description: "", status: "To do" });
      assert.throws(() => call("read_task", { id: privateTask.id }));
      assert.throws(() => call("list_runs", { taskId: privateTask.id }));
      assert.doesNotMatch(JSON.stringify(call("list_tasks")), /Private/);
      other.changeMemory({ operation: "add", category: "Practices", title: "Private memory", statement: "Other workspace.", scope: "Other", source: "Human", reason: "Confirmed." });
      assert.throws(() => call("read_memory", { id: other.searchMemory().entries[0].id }), /unavailable/);
    } finally { other.close(); }
    const prompt = workspaceChatPrompt(f.chats.create());
    assert.match(prompt, /read_workspace/);
    assert.doesNotMatch(prompt, /Do not read or write project files/);
    for (const name of ["read_workspace", "list_project_files", "read_project_file", "search_project_files", "list_tasks", "read_task", "search_memories", "read_memory", "list_runs", "read_run", "list_artifacts", "read_artifact"]) {
      assert.equal(workspaceChatTools.find(tool => tool.name === name)?.mutation, false);
    }
  } finally { f.close(); }
});


test("chat MCP advertises and executes inspection tools with recorded read-only activity", async () => {
  const f = fixture();
  try {
    const root = join(f.directory, "project"); mkdirSync(root); f.tasks.setWorkspacePath(root);
    writeFileSync(join(root, "README.md"), "Project overview");
    const response = await sendWorkspaceChat(f.tasks, f.chats, f.chats.create().id, "Inspect the project", model, async request => {
      const call = async (method: string, params?: unknown) => (await fetch(request.connection.url, {
        method: "POST", headers: { Authorization: `Bearer ${request.connection.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      })).json();
      const list = await call("tools/list");
      for (const tool of workspaceChatTools.filter(tool => !tool.mutation)) {
        assert.equal(list.result.tools.find((item: { name: string }) => item.name === tool.name)?.annotations.readOnlyHint, true);
      }
      const result = await call("tools/call", { name: "read_project_file", arguments: { path: "README.md" } });
      assert.equal(result.result.isError, undefined);
      assert.equal(JSON.parse(result.result.content[0].text).content, "Project overview");
      return "Read the project overview.";
    });
    assert.equal(response.error, null);
    assert.equal(response.activities[0].name, "read_project_file");
    assert.equal(response.activities[0].mutation, false);
    assert.equal(response.activities[0].status, "complete");
  } finally { f.close(); }
});

test("first-message titles use the lightweight model once and track separate usage", async () => {
  const f = fixture();
  try {
    for (const tool of ["codex", "claude"] as const) {
      const session = f.chats.create();
      let titles = 0;
      const titleRunner: import("./workspace-chat-runner.ts").WorkspaceChatRunner = async request => {
        titles++;
        assert.equal(request.kind, "workspace-chat-title");
        assert.equal(request.session.model, tool === "codex" ? "gpt-6-luna" : "haiku");
        assert.equal(request.session.effort, "low");
        const args = workspaceChatArgs(request, "/tmp/title", "/tmp/title/output");
        assert.ok(!args.some(arg => arg.includes(request.connection.token)));
        assert.ok(!args.includes("mcp__todai_workspace"));
        request.onUsage({ input_tokens: 20, cached_input_tokens: 0, output_tokens: 5 });
        return "Review board setup";
      };
      const selection = { tool, model: tool === "codex" ? model.model : "sonnet", effort: "high" };
      const response = await sendWorkspaceChat(f.tasks, f.chats, session.id, "Can you help me set up a board for reviews?", selection, async () => "Ready.", titleRunner);
      assert.equal(response.title, "Review board setup");
      assert.equal(response.model, selection.model);
      assert.equal(response.effort, "high");
      await sendWorkspaceChat(f.tasks, f.chats, session.id, "Next step", selection, async () => "Continue.", titleRunner);
      assert.equal(titles, 1);
    }
    assert.equal(f.tasks.usage().workspaceCredits().calls, 6);
  } finally { f.close(); }
});

test("title failures preserve responses and manual titles take priority", async () => {
  const f = fixture();
  try {
    const session = f.chats.create();
    const response = await sendWorkspaceChat(f.tasks, f.chats, session.id, "Explain columns", model,
      async () => "Columns organize tasks.", async () => { throw new Error("Title unavailable"); });
    assert.equal(response.title, "Explain columns");
    assert.equal(response.error, null);
    assert.equal(response.messages.length, 2);
    const manual = f.chats.create();
    f.chats.rename(manual.id, "My notes");
    await sendWorkspaceChat(f.tasks, f.chats, manual.id, "Explain columns", model,
      async () => "Ready.", async () => { assert.fail("Do not generate a manual title"); });
    assert.equal(f.chats.get(manual.id).title, "My notes");
    const renamed = f.chats.create();
    await sendWorkspaceChat(f.tasks, f.chats, renamed.id, "Explain columns", model,
      async () => "Ready.", async () => { f.chats.rename(renamed.id, "Custom title"); return "Column guide"; });
    assert.equal(f.chats.get(renamed.id).title, "Custom title");
  } finally { f.close(); }
});

test("workspace chat reads tagged skills with pagination and rejects unrelated files", () => {
  const f = fixture();
  try {
    f.tasks.setWorkspacePath(f.directory);
    const directory = join(f.directory, ".agents", "skills", "my-skill");
    mkdirSync(directory, { recursive: true });
    const path = join(realpathSync(directory), "SKILL.md");
    writeFileSync(path, "# My skill\nReview the selected task.");
    const first = callWorkspaceTool(f.tasks, "read_skill", { path, limit: 10 }) as { content: string; nextOffset: number };
    assert.equal(first.content, "# My skill");
    assert.equal(first.nextOffset, 10);
    const rest = callWorkspaceTool(f.tasks, "read_skill", { path, offset: 10 }) as { content: string; nextOffset: null };
    assert.equal(rest.content, "\nReview the selected task.");
    assert.equal(rest.nextOffset, null);
    const unrelated = join(f.directory, "private.txt");
    writeFileSync(unrelated, "Not a skill");
    assert.throws(() => callWorkspaceTool(f.tasks, "read_skill", { path: unrelated }), /available skill libraries/);
    const linked = join(f.directory, ".agents", "skills", "linked");
    mkdirSync(linked);
    symlinkSync(unrelated, join(linked, "SKILL.md"));
    assert.throws(() => callWorkspaceTool(f.tasks, "read_skill", { path: join(linked, "SKILL.md") }), /outside the skills directory/);
  } finally { f.close(); }
});

test("workspace chat publishes image artifacts with fixed ownership and omits file bytes from activity", async () => {
  const f = fixture();
  const records: import("../domain/workspace-chat.ts").WorkspaceChatActivity[] = [];
  const server = await openWorkspaceChatTools(f.tasks, new AbortController().signal, () => {}, "turn", activity => records.push(activity));
  try {
    const base64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1kAAAAASUVORK5CYII=";
    const input = { title: "Mockup", type: "file", filename: "mockup.png", mediaType: "image/png", base64 };
    const response = await fetch(server.connection.url, { method: "POST", headers: { Authorization: `Bearer ${server.connection.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "publish_artifact", arguments: input } }) });
    const result = await response.json();
    assert.equal(result.result.isError, undefined);
    const image = JSON.parse(result.result.content[0].text);
    assert.equal(image.creator, "Assistant");
    assert.equal(image.workspaceId, f.tasks.workspaceId);
    const artifacts = new ArtifactStore(f.path, f.tasks.workspaceId);
    try { assert.equal(artifacts.download(image.id).bytes.toString("base64"), base64); } finally { artifacts.close(); }
    assert.equal(records.length, 2);
    assert.equal(records[1].status, "complete");
    assert.ok(!JSON.stringify(records).includes(base64));
    assert.throws(() => callWorkspaceTool(f.tasks, "publish_artifact", { ...input, creator: "Human" }), /Unknown/);
    assert.throws(() => callWorkspaceTool(f.tasks, "publish_artifact", { ...input, base64: "invalid" }), /valid base64/);
  } finally { server.close(); f.close(); }
});

test("workspace image generation returns a saved artifact and rejects expired completion", async () => {
  const f = fixture();
  let active = true, expire = false;
  const server = await openWorkspaceChatTools(f.tasks, new AbortController().signal, () => { if (!active) throw new Error("Expired"); }, "turn", () => {}, async () => {
    if (expire) active = false;
    return Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1kAAAAASUVORK5CYII=", "base64");
  });
  try {
    const call = async () => (await (await fetch(server.connection.url, { method: "POST", headers: { Authorization: `Bearer ${server.connection.token}`, "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "generate_image", arguments: { title: "Mockup", prompt: "A settings panel" } } }) })).json()).result;
    const result = await call();
    assert.equal(result.isError, undefined);
    const artifact = JSON.parse(result.content[0].text);
    assert.equal(artifact.mediaType, "image/png");
    assert.equal(artifact.creator, "Assistant");
    expire = true;
    assert.equal((await call()).isError, true);
    const library = new ArtifactStore(f.path, f.tasks.workspaceId);
    try { assert.equal(library.list().length, 1); } finally { library.close(); }
  } finally { server.close(); f.close(); }
});
