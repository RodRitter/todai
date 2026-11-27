import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFeedback } from "./feedback.ts";

test("fallback questionnaire keeps Markdown questions and recommendation hints", () => {
  const value = { type: "feedback_request", question: "Set the scope.", recommendation: "Keep it small.", responseType: "questionnaire", questions: [
    { question: " **Where** should builds run? ", recommendation: " Use remote builds. " },
    { question: "Must tracking survive a restart?" },
  ] };
  const parsed = parseFeedback('```json\n' + JSON.stringify(value) + '\n```');
  assert.deepEqual(parsed?.questions, [{ question: "**Where** should builds run?", recommendation: "Use remote builds." }, value.questions[1]]);
  for (const questions of [undefined, [], [value.questions[0]], [null, null], ["One?", "Two?"], [{ question: "One?" }, { question: "Two?", recommendation: 7 }]])
    assert.throws(() => parseFeedback(JSON.stringify({ ...value, questions })), /questions/);
  assert.throws(() => parseFeedback(JSON.stringify({ ...value, responseType: "text" })), /Use questionnaire/);
});
