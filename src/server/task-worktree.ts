import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { Task, TaskWorktree } from "../domain/task.ts";

function git(cwd: string, ...args: string[]) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  }).trim();
}

export function validateBranchName(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Error("Enter a valid Git branch name.");
  const name = value.trim();
  if (!name) return null;
  try {
    if (name.startsWith("-") || name === "HEAD") throw new Error();
    execFileSync("git", ["check-ref-format", `refs/heads/${name}`], { stdio: "pipe" });
  } catch {
    throw new Error("Enter a valid Git branch name.");
  }
  return name;
}

export function planWorktree(workspace: string, task: Task, identity: string): TaskWorktree | undefined {
  let repository: string;
  try { repository = git(workspace, "rev-parse", "--show-toplevel"); }
  catch (error) {
    if (String((error as { stderr?: string }).stderr).includes("not a git repository")) return;
    throw error;
  }
  const subdirectory = relative(realpathSync(repository), realpathSync(workspace));
  // An untracked directory inside a repository is not a checkout of that project.
  if (subdirectory && !git(repository, "ls-tree", "HEAD", "--", subdirectory)) return;
  const key = createHash("sha256").update(identity).digest("hex").slice(0, 16);
  const common = git(repository, "rev-parse", "--path-format=absolute", "--git-common-dir");
  const requested = validateBranchName(task.branchName) ?? `todai/task-${task.taskNumber ?? "new"}-${key}`;
  const branches = new Set(git(repository, "for-each-ref", "--format=%(refname:strip=2)", "refs/heads").split("\n"));
  let branch = requested;
  for (let suffix = 1; branches.has(branch); suffix += 1) branch = `${requested}-${suffix}`;
  return {
    repository, path: join(common, "todai", "worktrees", key),
    subdirectory,
    branch,
    baseBranch: git(repository, "rev-parse", "--abbrev-ref", "HEAD"),
    baseCommit: git(repository, "rev-parse", "HEAD"), status: "creating",
  };
}

function verifyWorktree(record: TaskWorktree) {
  if (realpathSync(git(record.path, "rev-parse", "--show-toplevel")) !== realpathSync(record.path) ||
      git(record.path, "symbolic-ref", "--short", "HEAD") !== record.branch ||
      git(record.path, "rev-parse", "--path-format=absolute", "--git-common-dir") !==
        git(record.repository, "rev-parse", "--path-format=absolute", "--git-common-dir")) {
    throw new Error("The task worktree changed. Restore its branch and repository before retrying.");
  }
}

function assertNoProcesses(path: string) {
  let output: string;
  try {
    output = execFileSync("lsof", ["-a", "-d", "cwd", "-Fpn"], {
      encoding: "utf8", timeout: 5000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    const failure = error as { status?: number; stdout?: string; stderr?: string };
    if (failure.status === 1 && !failure.stdout?.trim() && !failure.stderr?.trim()) return;
    throw new Error("Could not check task processes. Keep the worktree and retry cleanup.");
  }
  const canonical = realpathSync(path);
  for (const line of output.split("\n")) {
    if (line.startsWith("n") && (line.slice(1) === canonical || line.slice(1).startsWith(`${canonical}/`)))
      throw new Error("A process still uses the task worktree. Stop it, then retry cleanup.");
  }
}

export function openWorktree(record: TaskWorktree): string {
  if (record.mergedInto) throw new Error("This task branch was merged and removed. Reset the task before starting new code work.");
  if (!existsSync(record.path)) {
    mkdirSync(dirname(record.path), { recursive: true });
    let branchExists = false;
    try { git(record.repository, "show-ref", "--verify", `refs/heads/${record.branch}`); branchExists = true; } catch {}
    if (record.headCommit && !branchExists)
      throw new Error("The task branch was deleted. Restore the branch before running this task.");
    // Recover an interrupted removal before recreating the same managed worktree.
    removeMissingRegistration(record);
    if (branchExists) git(record.repository, "worktree", "add", record.path, record.branch);
    else git(record.repository, "worktree", "add", "-b", record.branch, record.path, record.baseCommit);
  }
  return readWorktree(record);
}

export function readWorktree(record: TaskWorktree): string {
  verifyWorktree(record);
  return resolve(record.path, record.subdirectory);
}

function removeMissingRegistration(record: TaskWorktree) {
  if (git(record.repository, "worktree", "list", "--porcelain").split("\n").includes(`worktree ${record.path}`))
    git(record.repository, "worktree", "remove", record.path);
}

function assertRemovableWorktree(record: TaskWorktree) {
  verifyWorktree(record);
  assertNoProcesses(record.path);
  for (const state of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "BISECT_LOG"]) {
    if (existsSync(git(record.path, "rev-parse", "--path-format=absolute", "--git-path", state)))
      throw new Error("Finish the current Git operation before removing the task worktree.");
  }
  if (git(record.path, "ls-files", "--unmerged")) throw new Error("Resolve Git conflicts before removing the task worktree.");
  if (git(record.path, "submodule", "status")) throw new Error("This task has submodules. Preserve their changes before manual cleanup.");
}

// Archive and reset discard the task checkout, including unfinished changes.
// Missing resources are allowed so a partially completed cleanup can be retried.
export function discardWorktree(record: TaskWorktree) {
  if (record.mergedInto) return;
  if (existsSync(record.path)) {
    assertRemovableWorktree(record);
    git(record.repository, "worktree", "remove", "--force", record.path);
  } else {
    removeMissingRegistration(record);
  }
  if (git(record.repository, "branch", "--list", record.branch))
    git(record.repository, "branch", "-D", "--", record.branch);
}

export function closeWorktree(record: TaskWorktree, task: Task): TaskWorktree {
  if (existsSync(record.path)) {
    assertRemovableWorktree(record);
    git(record.path, "add", "--all");
    if (git(record.path, "diff", "--cached", "--name-only"))
      git(record.path, "commit", "-m", `Complete TASK-${task.taskNumber ?? task.id}: ${task.title}`);
    if (git(record.path, "status", "--porcelain")) throw new Error("The task still has uncommitted changes. Retry cleanup after saving them.");
    verifyWorktree(record);
    assertNoProcesses(record.path);
    const headCommit = git(record.path, "rev-parse", "HEAD");
    // Git removes ignored dependencies and build caches, while retaining the branch.
    git(record.repository, "worktree", "remove", "--force", record.path);
    return { ...record, headCommit, status: "removed", error: undefined };
  }
  const headCommit = git(record.repository, "rev-parse", `refs/heads/${record.branch}`);
  removeMissingRegistration(record);
  return { ...record, headCommit, status: "removed", error: undefined };
}

export function worktreeHead(record: TaskWorktree) {
  return git(record.repository, "rev-parse", `refs/heads/${record.branch}`);
}

export type MergeOptions = { sourceBranch: string; currentBranch: string | null; branches: string[] };

export function worktreeMergeOptions(record: TaskWorktree): MergeOptions {
  if (record.mergedInto) throw new Error("This task branch was already merged and removed.");
  git(record.repository, "show-ref", "--verify", `refs/heads/${record.branch}`);
  let currentBranch: string | null = null;
  try { currentBranch = git(record.repository, "symbolic-ref", "--short", "HEAD"); } catch { /* Detached HEAD has no default. */ }
  return { sourceBranch: record.branch, currentBranch,
    branches: git(record.repository, "for-each-ref", "--format=%(refname:strip=2)", "refs/heads").split("\n").filter(branch => branch && branch !== record.branch) };
}

export function mergeTaskWorktree(record: TaskWorktree, task: Task, target: unknown): TaskWorktree {
  const branch = validateBranchName(target);
  const options = worktreeMergeOptions(record);
  if (!branch || !options.branches.includes(branch)) throw new Error("Choose an existing target branch other than the task branch.");
  const repository = record.repository;
  for (const state of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD", "rebase-merge", "rebase-apply", "BISECT_LOG"]) {
    if (existsSync(git(repository, "rev-parse", "--path-format=absolute", "--git-path", state)))
      throw new Error("Finish the current Git operation in the workspace before merging.");
  }
  if (git(repository, "status", "--porcelain")) throw new Error("Commit or stash workspace changes before merging.");
  if (git(repository, "submodule", "status")) throw new Error("Merge projects with submodules manually.");
  // Git refuses to switch to a branch checked out in another worktree.
  if (options.currentBranch !== branch) git(repository, "switch", "--", branch);
  if (existsSync(record.path)) {
    assertRemovableWorktree(record);
    git(record.path, "add", "--all");
    if (git(record.path, "diff", "--cached", "--name-only"))
      git(record.path, "commit", "-m", `Complete TASK-${task.taskNumber ?? task.id}: ${task.title}`);
    if (git(record.path, "status", "--porcelain")) throw new Error("The task still has uncommitted changes. Save them before merging.");
  }
  const sourceHead = worktreeHead(record);
  try {
    git(repository, "-c", "merge.autoStash=false", "merge", "--no-edit", "--no-squash", "--", `refs/heads/${record.branch}`);
  } catch (error) {
    if (existsSync(git(repository, "rev-parse", "--path-format=absolute", "--git-path", "MERGE_HEAD"))) {
      try { git(repository, "merge", "--abort"); }
      catch { throw new Error("Merge failed and could not be aborted. Resolve the merge in the workspace. The task branch remains."); }
    }
    const detail = String((error as { stderr?: string }).stderr || (error as { stdout?: string }).stdout || "").trim();
    throw new Error(`Merge failed. The task branch and worktree remain. ${detail}`);
  }
  git(repository, "merge-base", "--is-ancestor", sourceHead, `refs/heads/${branch}`);
  if (worktreeHead(record) !== sourceHead) throw new Error("The task branch changed during the merge. Retry before cleanup.");
  const closed = closeWorktree(record, task);
  if (closed.headCommit !== sourceHead) throw new Error("New task changes remain on the branch. Merge again before removing it.");
  // Delete only the exact source revision that was merged.
  git(repository, "update-ref", "-d", `refs/heads/${record.branch}`, sourceHead);
  return { ...closed, mergedInto: branch };
}
