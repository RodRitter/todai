import type { DatabaseSync } from "node:sqlite";
import type { ProgressUpdate, RunProgress } from "../domain/run-progress.ts";

export function initializeProgressSchema(db: DatabaseSync) {
  for (const column of ["resumedFromRunId", "executionWorkspace", "worktreeMode"]) {
    if (!db.prepare("PRAGMA table_info(runs)").all().some(field => field.name === column))
      db.exec(`ALTER TABLE runs ADD COLUMN ${column} TEXT`);
  }
  if (!db.prepare("PRAGMA table_info(comments)").all().some(field => field.name === "updatedAt"))
    db.exec("ALTER TABLE comments ADD COLUMN updatedAt TEXT");
  db.exec(`CREATE TABLE IF NOT EXISTS run_progress (
    runId TEXT PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
    snapshot TEXT NOT NULL
  )`);
}

// The caller checks workspace ownership. Each attempt retains its last saved state.
export function readProgress(db: DatabaseSync, runId: string): RunProgress {
  const row = db.prepare("SELECT snapshot FROM run_progress WHERE runId = ?").get(runId);
  return row ? JSON.parse(String(row.snapshot)) : { id: runId, revision: 0, goals: [], recoverySummary: "", nextAction: "" };
}

export function writeProgress(db: DatabaseSync, runId: string, progress: RunProgress) {
  db.prepare("INSERT INTO run_progress (runId, snapshot) VALUES (?, ?) ON CONFLICT(runId) DO UPDATE SET snapshot = excluded.snapshot")
    .run(runId, JSON.stringify(progress));
}

export function parseProgressUpdate(input: unknown): ProgressUpdate {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Supply a progress update.");
  const value = input as Record<string, unknown>;
  if (Object.keys(value).some(key => !["revision", "body", "goals", "recoverySummary", "nextAction"].includes(key)))
    throw new Error("Unknown progress field.");
  if (!Number.isSafeInteger(value.revision) || Number(value.revision) < 0) throw new Error("Supply the current progress revision.");
  if (Object.keys(value).length === 1) throw new Error("Supply a progress field to update.");
  for (const key of ["body", "recoverySummary", "nextAction"]) {
    if (key in value && (typeof value[key] !== "string" || value[key].length > 32000 || (key === "body" && !value[key].trim())))
      throw new Error(`Supply valid ${key} text, at most 32000 characters.`);
  }
  if ("goals" in value) {
    if (!Array.isArray(value.goals) || value.goals.length > 100) throw new Error("Supply at most 100 goals.");
    const ids = new Set<string>();
    for (const goal of value.goals) {
      if (!goal || typeof goal !== "object" || Array.isArray(goal) || Object.keys(goal).some(key => !["id", "title", "status"].includes(key)) ||
          typeof goal.id !== "string" || !goal.id.trim() || goal.id.length > 100 || ids.has(goal.id) ||
          typeof goal.title !== "string" || !goal.title.trim() || goal.title.length > 500 ||
          !["pending", "in_progress", "complete", "blocked"].includes(goal.status)) throw new Error("Supply valid goals with unique IDs, titles, and states.");
      ids.add(goal.id);
    }
  }
  return value as ProgressUpdate;
}
