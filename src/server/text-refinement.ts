export type TextRefinement = { draft: string; selectedText: string; title: string };

export function parseTextRefinement(value: unknown): TextRefinement {
  if (!value || typeof value !== "object") throw new Error("Enter text to refine.");
  const { draft, selectedText, title } = value as Record<string, unknown>;
  if (typeof draft !== "string" || !draft.trim() || draft.length > 100000 ||
      typeof selectedText !== "string" || !selectedText.trim() || selectedText.length > 20000 ||
      typeof title !== "string" || title.length > 2000)
    throw new Error("Select text to refine. The draft must be under 100,000 characters and the selection under 20,000 characters.");
  return { draft, selectedText, title };
}

export { textRefinementPrompt } from "../templates/prompts/text-refinement.ts";
