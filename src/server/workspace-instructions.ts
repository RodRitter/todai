import { createHash, randomUUID } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { agentFileNames, type AgentFileName, type WorkspaceInstructions } from "../domain/workspace-instructions.ts";

export class InstructionsError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export function parseAgentFileName(input: unknown): AgentFileName {
  if (typeof input !== "string" || !agentFileNames.includes(input as AgentFileName)) throw new InstructionsError("Choose a supported agent file.");
  return input as AgentFileName;
}

export function readInstructions(workspace: string, name: AgentFileName = "AGENTS.md"): WorkspaceInstructions {
  const path = join(realpathSync(workspace), parseAgentFileName(name));
  let stat;
  try { stat = lstatSync(path); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { path, exists: false, content: "", revision: null };
    throw error;
  }
  if (!stat.isFile() || stat.size > 1024 * 1024) throw new InstructionsError(`${name} must be a regular text file smaller than 1 MB.`);
  const content = readFileSync(path, "utf8");
  return { path, exists: true, content, revision: createHash("sha256").update(content).digest("hex") };
}

export function saveInstructions(workspace: string, input: unknown, name: AgentFileName = "AGENTS.md"): WorkspaceInstructions {
  if (!input || typeof input !== "object") throw new InstructionsError("Send the file content and saved revision.");
  const { content, revision, path } = input as Record<string, unknown>;
  if (typeof content !== "string" || Buffer.byteLength(content) > 1024 * 1024 || (revision !== null && typeof revision !== "string")) {
    throw new InstructionsError("Send text smaller than 1 MB and its saved revision.");
  }
  const current = readInstructions(workspace, name);
  if (current.path !== path || current.revision !== revision) throw new InstructionsError(`${name} changed. Copy your edits, then reload the file.`, 409);
  if (!current.exists) throw new InstructionsError(`${name} no longer exists. Reload Agent Files.`, 404);
  {
    const temporary = `${current.path}.${randomUUID()}.tmp`;
    try {
      writeFileSync(temporary, content, { flag: "wx", mode: lstatSync(current.path).mode & 0o777 });
      renameSync(temporary, current.path);
    } finally {
      try { unlinkSync(temporary); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    }
  }
  return readInstructions(workspace, name);
}

export function listAgentFiles(workspace: string): AgentFileName[] {
  const root = realpathSync(workspace);
  return agentFileNames.filter((name) => {
    try { return lstatSync(join(root, name)).isFile(); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
      throw error;
    }
  });
}
