import { commentIntentInstructions } from "../templates/prompts/intent.ts";
import type { AgentProfile, ExecutionTool } from "../domain/column-agent.ts";

export function intentProfile(tool: ExecutionTool): AgentProfile {
  return {
    id: "comment-intent", name: "Intent", tool,
    model: tool === "codex" ? "gpt-6-luna" : "haiku",
    effort: "low", permissions: tool === "codex" ? "read-only" : "dontAsk",
    instructions: commentIntentInstructions,
  };
}

export function orderedReplies(output: string, agents: AgentProfile[]): AgentProfile[] {
  const ids: unknown = JSON.parse(output.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  if (!Array.isArray(ids) || new Set(ids).size !== ids.length ||
      ids.some((id) => typeof id !== "string" || !agents.some((agent) => agent.id === id)))
    throw new Error("Intent agent must return a JSON array of unique selected tagged agent IDs.");
  return ids.map((id) => agents.find((agent) => agent.id === id)!);
}
