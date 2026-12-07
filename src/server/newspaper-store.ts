import { DatabaseSync } from "node:sqlite";
import { processIdentity } from "./process-identity.ts";
import type { NewspaperEdition, NewspaperState } from "../domain/newspaper.ts";
export class NewspaperStore {
  private db: DatabaseSync;
  private workspaceId: string;
  constructor(path: string, workspaceId: string) {
    this.workspaceId = workspaceId;
    if (!workspaceId) throw new Error("A workspace ID is required.");
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS workspace_newspaper (workspaceId TEXT PRIMARY KEY, edition TEXT, job TEXT, pid INTEGER, identity TEXT, error TEXT)");
    this.db.prepare("INSERT OR IGNORE INTO workspace_newspaper(workspaceId) VALUES(?)").run(workspaceId);
  }
  state(): NewspaperState {
    let row = this.db.prepare("SELECT * FROM workspace_newspaper WHERE workspaceId=?").get(this.workspaceId)!;
    if (row.job && processIdentity(Number(row.pid)) !== row.identity) {
      this.db.prepare("UPDATE workspace_newspaper SET job=NULL,error='Generation was interrupted. Generate again.' WHERE workspaceId=? AND job=?").run(this.workspaceId, row.job);
      row = this.db.prepare("SELECT * FROM workspace_newspaper WHERE workspaceId=?").get(this.workspaceId)!;
    }
    return { edition: row.edition ? JSON.parse(String(row.edition)) : null, running: !!row.job, error: row.error ? String(row.error) : null, jobId: row.job ? String(row.job) : null };
  }
  begin(id: string) {
    this.state();
    return this.db.prepare("UPDATE workspace_newspaper SET job=?,pid=?,identity=?,error=NULL WHERE workspaceId=? AND job IS NULL").run(id, process.pid, processIdentity(process.pid), this.workspaceId).changes > 0;
  }
  finish(id: string, edition?: NewspaperEdition, error?: string) {
    this.db.prepare("UPDATE workspace_newspaper SET edition=COALESCE(?,edition),job=NULL,error=? WHERE workspaceId=? AND job=?").run(edition ? JSON.stringify(edition) : null, error ?? null, this.workspaceId, id);
  }
  close() { this.db.close(); }
}
