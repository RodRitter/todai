import type { FeedbackQuestion } from "../domain/task.ts";

export type FeedbackRequest = { question: string; recommendation: string; questions?: FeedbackQuestion[]; responseType?: "text" | "approval" | "questionnaire" };

// A reserved final-response envelope shared by both CLI executors.
export function parseFeedback(summary: string): FeedbackRequest | undefined {
  const text = summary.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/, "$1");
  let value;
  try { value = JSON.parse(text); }
  catch {
    if (/^\{\s*"type"\s*:\s*"feedback_request"/.test(text))
      throw new Error("The agent returned an invalid feedback request.");
    return;
  }
  if (value?.type !== "feedback_request") return;
  if (typeof value.question !== "string" || !value.question.trim() ||
      typeof value.recommendation !== "string" || !value.recommendation.trim())
    throw new Error("Feedback requests require a question and recommendation.");
  if (value.responseType !== undefined && value.responseType !== "text" && value.responseType !== "approval" && value.responseType !== "questionnaire")
    throw new Error("Feedback responseType must be text, approval, or questionnaire.");
  if (value.responseType === "questionnaire" && (!Array.isArray(value.questions) || value.questions.length < 2 ||
      !value.questions.every((item: FeedbackQuestion) => item && typeof item.question === "string" && item.question.trim() &&
        (item.recommendation === undefined || typeof item.recommendation === "string"))))
    throw new Error("Questionnaire feedback requires at least two nonempty questions.");
  if (value.questions !== undefined && value.responseType !== "questionnaire")
    throw new Error("Use questionnaire responseType for multiple questions.");
  return { ...(value.responseType === "questionnaire" ? { questions: value.questions.map((item: FeedbackQuestion) => ({ question: item.question.trim(), ...(item.recommendation?.trim() ? { recommendation: item.recommendation.trim() } : {}) })) } : {}), ...(value.responseType ? { responseType: value.responseType } : {}), question: value.question.trim(), recommendation: value.recommendation.trim() };
}
