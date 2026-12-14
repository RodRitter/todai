export const agentFileNames = ["AGENTS.md", "DESIGN.md", "CLAUDE.md", "GEMINI.md"] as const;
export type AgentFileName = typeof agentFileNames[number];

export interface WorkspaceInstructions {
  path: string;
  exists: boolean;
  content: string;
  revision: string | null;
}
