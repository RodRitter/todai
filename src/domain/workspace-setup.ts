import { starterAgents } from "../templates/prompts/starter-agents.ts";
import { parseUserName } from "./user-name.ts";
import { statuses } from "./task.ts";
import type { AgentProfile } from "./column-agent.ts";

export { starterAgents } from "../templates/prompts/starter-agents.ts";

export type WorkspaceSetup = { userName?: string; columns: string[]; starterAgentIds: string[] };
export class WorkspaceSetupError extends Error {}

export function parseWorkspaceSetup(input: unknown): WorkspaceSetup {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new WorkspaceSetupError("Enter workspace setup options.");
  const value = input as Partial<WorkspaceSetup>;
  const user = value.userName !== undefined ? { userName: parseUserName(value.userName) } : {};
  if ("configuration" in input)
    throw new WorkspaceSetupError("Import files from the Import and export settings section.");
  const columns = value.columns ?? [...statuses];
  const ids = value.starterAgentIds ?? [];
  if (!Array.isArray(columns) || !columns.length || columns.some((name) => typeof name !== "string" || !name.trim()))
    throw new WorkspaceSetupError("Give each column a name and keep at least one column.");
  const names = columns.map((name) => name.trim());
  if (new Set(names).size !== names.length) throw new WorkspaceSetupError("Use a different name for each column.");
  if (!Array.isArray(ids) || ids.some((id) => !starterAgents.some((agent) => agent.id === id)) || new Set(ids).size !== ids.length)
    throw new WorkspaceSetupError("Choose valid starter agents.");
  return { columns: names, starterAgentIds: ids, ...user };
}

export function starterAgentProfile(id: string, profileId: string): AgentProfile {
  const starter = starterAgents.find((agent) => agent.id === id)!;
  return { id: profileId, name: starter.name, instructions: starter.instructions, permissions: starter.permissions, tool: "codex", model: "gpt-6.1-sol", effort: "medium" };
}
