import { agentOutputPolicy } from "./output-policy.ts";

export function devJournalPrompt(instructions: string, request: unknown) {
  return [instructions, agentOutputPolicy, "Use only the supplied Git tools. Return JSON only. Request data:", JSON.stringify(request)].join("\n\n");
}
