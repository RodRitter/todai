---
name: explain-simply
description: Explain the previous answer or a specified topic again with brief context and plain language. Use when the user says an explanation was unclear, asks for simpler or shorter wording, or says "re-pitch that", "what does that mean", or "I do not understand". Keep the response short and use ASD-STE100 Simplified Technical English.
---

# Explain simply

Treat the request as feedback that the previous explanation did not communicate its meaning.
Explain the same point again with a clearer structure and simpler words.
Keep the output succinct and short. The instruction length does not determine the response length.

## When to apply

Apply this skill automatically when the user asks for a clearer explanation of the previous message or a specified topic.
The user does not need to name the skill.
Recognize requests such as these:

- "Explain that more simply."
- "You lost me."
- "What does that mean?"
- "Stop. Re-pitch that."
- "Give me the short version."
- "Explain why this matters."

Use conversation context to identify the topic and the point that needs clarification.
Do not ask the user to repeat a topic that is already clear from the conversation.
If several topics are equally plausible, ask one short question to identify the intended topic.
Do not apply this skill to unrelated implementation requests or requests to shorten a document without explaining it.
If the user requests more detail, provide that detail while keeping the language simple.

## Build the explanation

Identify the central point, the minimum context needed, and its practical meaning for the user.
Choose a different explanation structure when the previous structure caused confusion.
Do not merely replace technical words while keeping the same dense explanation.

Usually use one short paragraph with two to four sentences:

1. Give one sentence of context when the reader needs it.
2. State the central point in direct language.
3. Explain the practical effect or next step, if relevant.

Aim for 40 to 80 words. Use fewer words when they are enough.
Treat this range as a guide, not a quota or a reason to omit essential information.
Use a short list only when separate steps or choices are easier to understand that way.
Avoid headings for a short explanation.
Do not add a recap after the explanation.

Use one concrete example only when it makes the point easier to understand.
Prefer an example from the user's task over an unrelated analogy.
If an analogy helps, keep it short and do not imply that the analogy is exact.
Omit implementation details unless the user needs them to understand the result or make a decision.

## Language

Use ASD-STE100 Simplified Technical English for all user-facing prose.
Follow the workspace writing rules when available.
Use these practical rules when no local reference is available:

- Use short, direct sentences with one topic each.
- Limit instructions to 20 words per sentence and descriptions to 25 words.
- Use active voice and name the person or system that performs the action.
- Use familiar, concrete words and consistent terms.
- Explain an unfamiliar technical term before relying on it.
- Use complete words instead of contractions.
- Keep exact code, commands, identifiers, and quoted text unchanged.

Use an adult, respectful tone. Simple language does not require childish examples.
Start with the explanation, without an apology or a statement about making the explanation simpler.
Avoid filler, rhetorical questions, unnecessary qualifications, and unsolicited offers to explain more.
Do not describe the process used to rewrite the answer.

## Preserve meaning

Keep the original claim, scope, and important conditions accurate.
Keep material uncertainty, risks, and blockers visible in plain language.
Do not turn an assumption into a fact to make the explanation shorter.
If the previous answer was wrong, correct the error directly instead of repeating it more simply.
Retain a source link when the claim requires evidence, but do not repeat an unnecessary source list.
Do not browse or use tools only to reword information already available.
Use tools when the requested explanation needs missing evidence or a factual correction.

## Final check

Before responding, check that the reader can identify the main point and its practical meaning.
Remove repeated ideas and details that do not help explain that point.
Confirm that the response answers the user's actual confusion and remains short.
