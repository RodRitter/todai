import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { parseNewspaperRequest, readHistory, localDate, parseArticles } from "./newspaper-history.ts";
import { NewspaperStore } from "./newspaper-store.ts";
import { openNewspaperTools } from "./newspaper-tools.ts";
const input = { branch: "main", startDate: "2026-12-01", endDate: "2026-12-07", timezone: "Africa/Johannesburg", tool: "codex" as const, model: "test", effort: "medium" as const };
test("validates dates, branch input, model settings, and timezone", () => {
  assert.deepEqual(parseNewspaperRequest(input), input);
  for (const change of [{ startDate: "2026-02-30" }, { startDate: "2026-12-08" }, { branch: "--all" }, { timezone: "invalid" }, { effort: "invalid" }]) assert.throws(() => parseNewspaperRequest({ ...input, ...change }));
  assert.equal(localDate("2026-11-30T22:00:00Z", input.timezone), "2026-12-01");
  assert.equal(localDate("2026-12-07T22:00:00Z", input.timezone), "2026-12-08");
  assert.equal(localDate("2026-03-08T07:00:00Z", "America/New_York"), "2026-03-08");
});
test("validates article references and refuses an empty model result", () => {
  const commits = [{ id: "abc", subject: "Change", timestamp: "2026-12-01" }];
  const article = { headline: "Change", prominence: "major", category: "Features", body: "A change.", commits: ["abc"] };
  assert.equal(parseArticles(JSON.stringify({ articles: [article] }), commits).length, 1);
  assert.throws(() => parseArticles(JSON.stringify({ articles: [{ ...article, commits: ["invented"] }] }), commits));
  assert.throws(() => parseArticles('{"articles":[]}', commits));
});
test("reads only the selected branch and date range; tools restrict commit access", async () => {
  const root = mkdtempSync(join(tmpdir(), "times-git-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env: { ...process.env, GIT_AUTHOR_DATE: "2026-12-02T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-02T12:00:00Z" }, stdio: "pipe" });
  try {
    git("init", "-b", "main"); git("config", "user.name", "Test"); git("config", "user.email", "test@example.com");
    writeFileSync(join(root, "feature.txt"), "Feature\n"); git("add", "."); git("commit", "-m", "Add feature");
    git("init", "--bare", "remote.git"); git("remote", "add", "origin", "./remote.git"); git("push", "origin", "main");
    const history = await readHistory(root, input); assert.equal(history.commits.length, 1); assert.equal(history.commits[0].author, "Test");
    assert.equal((await readHistory(root, { ...input, startDate: "2027-01-01", endDate: "2027-01-02" })).commits.length, 0);
    await assert.rejects(readHistory(root, { ...input, branch: "prod_mob" }), { message: 'Cannot fetch branch "prod_mob" from origin. Check the branch name, remote access, and network connection.' });
    const tools = await openNewspaperTools(root, history.commits, new AbortController().signal);
    try {
      const call = async (id: string) => (await fetch(tools.connection.url, { method: "POST", headers: { Authorization: `Bearer ${tools.connection.token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "read_commit", arguments: { id } } }) })).json();
      assert.equal((await call("unselected")).result.isError, true);
      assert.match((await call(history.head)).result.content[0].text, /Feature/);
      assert.equal((await fetch(tools.connection.url, { method: "POST" })).status, 403);
    } finally { tools.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("generation fetches remote history and excludes local-only commits", async () => {
  const root = mkdtempSync(join(tmpdir(), "times-remote-"));
  const remote = join(root, "remote.git"), local = join(root, "local");
  const git = (cwd: string, ...args: string[]) => execFileSync("git", args, { cwd, env: { ...process.env, GIT_AUTHOR_DATE: "2026-12-02T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-02T12:00:00Z" }, stdio: "pipe" }).toString().trim();
  try {
    git(root, "init", "--bare", remote);
    git(root, "init", "-b", "main", local);
    git(local, "config", "user.name", "Test"); git(local, "config", "user.email", "test@example.com");
    git(local, "remote", "add", "origin", remote);
    git(local, "commit", "--allow-empty", "-m", "Published change");
    git(local, "push", "origin", "main");
    const published = git(local, "rev-parse", "HEAD");
    git(local, "commit", "--allow-empty", "-m", "Local-only change");
    assert.equal((await readHistory(local, input)).head, published);
    // Advance the remote without updating this checkout's tracking reference.
    const writer = join(root, "writer");
    git(root, "clone", "-b", "main", remote, writer);
    git(writer, "config", "user.name", "Test"); git(writer, "config", "user.email", "test@example.com");
    git(writer, "commit", "--allow-empty", "-m", "New remote change");
    git(writer, "push", "origin", "main");
    const history = await readHistory(local, input);
    assert.equal(history.head, git(writer, "rev-parse", "HEAD"));
    assert.deepEqual(history.commits.map(c => c.subject), ["New remote change", "Published change"]);
    git(writer, "push", "origin", "main:remote-only");
    assert.equal((await readHistory(local, { ...input, branch: "remote-only" })).head, history.head);
    git(writer, "push", "origin", "--delete", "remote-only");
    await assert.rejects(readHistory(local, { ...input, branch: "remote-only" }));
    git(local, "remote", "set-url", "origin", join(root, "missing.git"));
    await assert.rejects(readHistory(local, input));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test("serializes generation and preserves the last edition after failure", () => {
  const root = mkdtempSync(join(tmpdir(), "times-store-")), path = join(root, "db.sqlite");
  const a = new NewspaperStore(path, "workspace-a"), b = new NewspaperStore(path, "workspace-a");
  try {
    assert.equal(a.begin("first"), true); assert.equal(b.begin("second"), false);
    const edition = { ...input, generatedAt: "2026-12-07", head: "abc", articles: [], commits: [] };
    a.finish("first", edition); assert.deepEqual(b.state().edition, edition);
    assert.equal(b.begin("second"), true); a.finish("first", undefined, "stale failure"); assert.equal(b.state().running, true);
    b.finish("second", undefined, "Failed"); assert.deepEqual(a.state().edition, edition); assert.equal(a.state().error, "Failed");
  } finally { a.close(); b.close(); rmSync(root, { recursive: true, force: true }); }
});

test("recovers an interrupted generation without discarding its edition", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const root = mkdtempSync(join(tmpdir(), "times-recovery-")), path = join(root, "db.sqlite");
  const store = new NewspaperStore(path, "workspace-a");
  try {
    store.begin("old");
    const db = new DatabaseSync(path); db.prepare("UPDATE workspace_newspaper SET identity='previous process' WHERE workspaceId='workspace-a'").run(); db.close();
    assert.equal(store.state().running, false); assert.match(store.state().error!, /interrupted/);
    assert.equal(store.begin("new"), true);
  } finally { store.close(); rmSync(root, { recursive: true, force: true }); }
});

test("generation loads the skill, saves validated output, and preserves it after invalid output", async () => {
  const { TaskStore } = await import("./task-store.ts");
  const { startNewspaper } = await import("./newspaper-service.ts");
  const root = mkdtempSync(join(tmpdir(), "times-service-")), path = join(root, "tasks.sqlite");
  const tasks = new TaskStore(path);
  tasks.setWorkspacePath(root);
  const store = new NewspaperStore(path, tasks.workspaceId);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, env: { ...process.env, GIT_AUTHOR_DATE: "2026-12-02T12:00:00Z", GIT_COMMITTER_DATE: "2026-12-02T12:00:00Z" }, stdio: "pipe" });
  const wait = async () => { for (let i = 0; i < 100 && store.state().running; i++) await new Promise(r => setTimeout(r, 20)); assert.equal(store.state().running, false); };
  try {
    git("init", "-b", "main"); git("config", "user.name", "Test"); git("config", "user.email", "test@example.com");
    writeFileSync(join(root, "feature.txt"), "A new feature\n"); git("add", "feature.txt"); git("commit", "-m", "Add feature");
    git("init", "--bare", "remote.git"); git("remote", "add", "origin", "./remote.git"); git("push", "origin", "main:prod_mob");
    const head = git("rev-parse", "HEAD").toString().trim();
    startNewspaper(path, tasks.workspaceId, { ...input, branch: "prod_mob" }, { runner: async request => {
      assert.equal(request.kind, "newspaper"); if (request.kind === "newspaper") assert.match(request.prompt, /newspaper-chronicle/);
      return JSON.stringify({ articles: [{ headline: "A new feature", prominence: "major", category: "Features", body: "The repository adds a feature file.", commits: [head] }] });
    } });
    await wait(); assert.equal(store.state().edition?.head, head); const previous = store.state().edition;
    startNewspaper(path, tasks.workspaceId, { ...input, branch: "prod_mob" }, { runner: async () => "invalid JSON" });
    await wait(); assert.ok(store.state().error); assert.deepEqual(store.state().edition, previous);
  } finally { tasks.close(); store.close(); rmSync(root, { recursive: true, force: true }); }
});

test("workspace editions and generation locks remain separate", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const root = mkdtempSync(join(tmpdir(), "times-isolation-")), path = join(root, "db.sqlite");
  const legacy = new DatabaseSync(path);
  legacy.exec("CREATE TABLE newspaper (id INTEGER PRIMARY KEY, edition TEXT); INSERT INTO newspaper VALUES (1, '{}')"); legacy.close();
  const a = new NewspaperStore(path, "a"), b = new NewspaperStore(path, "b");
  try {
    assert.equal(a.state().edition, null); assert.equal(b.state().edition, null);
    assert.equal(a.begin("a-job"), true); assert.equal(b.begin("b-job"), true);
    const edition = { ...input, generatedAt: "2026-12-07", head: "workspace-a-commit", articles: [], commits: [] };
    a.finish("a-job", edition);
    assert.equal(b.state().edition, null); assert.equal(b.state().running, true);
    b.finish("a-job", edition); assert.equal(b.state().edition, null);
    b.finish("b-job", undefined, "Workspace B failed.");
    assert.deepEqual(a.state().edition, edition); assert.equal(a.state().error, null);
  } finally { a.close(); b.close(); rmSync(root, { recursive: true, force: true }); }
});


test("article attribution uses only referenced commit authors and supports older editions", async () => {
  const { articleAuthors } = await import("../domain/newspaper.ts");
  const article = { headline: "Change", prominence: "major" as const, category: "Features", body: "Change.", commits: ["a", "b", "c"] };
  const commit = { subject: "Change", timestamp: "2026-12-02" };
  assert.deepEqual(articleAuthors(article, [{ ...commit, id: "a", author: "Alex" }, { ...commit, id: "b", author: "Alex" }, { ...commit, id: "c", author: "Sam" }, { ...commit, id: "other", author: "Unrelated" }]), ["Alex", "Sam"]);
  assert.deepEqual(articleAuthors(article, [{ ...commit, id: "a" }]), []);
});
