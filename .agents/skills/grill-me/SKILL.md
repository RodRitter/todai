---
name: grill-me
description: Test a plan, decision, or design through rounds of questions until the user confirms a shared understanding.
disable-model-invocation: true
---

# Grill me

Interview the user until you reach a shared understanding of the plan, decision, or design.
Map decisions as a **design tree**. Each decision connects to the decisions that depend on it.

## Question rounds

Work through the design tree in rounds.
The **frontier** contains decisions whose required facts and earlier decisions are settled.
Ask all independent frontier questions in the same round. Number each question and give a recommended answer with a short reason.
Wait for the user's answers before starting the next round.

Use the host application's structured feedback mechanism when available. Put recommended answers in its recommendation fields.
Otherwise, use this format:

```markdown
❓ **Q1** - **<question title>**: <question and relevant choices>

➡️ <recommended answer and short reason>

---

❓ **Q2** - **<question title>**: <question and relevant choices>

➡️ <recommended answer and short reason>
```

After each round, update the design tree with the user's answers.
Ask newly available questions in the next round.
If one question depends on an unanswered question, keep it for a later round.
Do not treat a recommendation or silence as a decision.

## Facts and decisions

Find available facts through the filesystem, tools, and other relevant sources.
Do not ask the user for facts you can obtain directly.
Use a sub-agent to investigate missing facts when sub-agents are available. Otherwise, investigate them yourself.
Treat an investigation in progress as an unsettled requirement.
Ask other independent questions while the investigation runs.
Wait for the result before asking questions that depend on it.

The user makes the decisions. Present each decision and wait for the answer.
Report observed facts and test results without private reasoning.

## Completion

Finish when every relevant branch is settled and no questions remain in the frontier.
Summarize the agreed decisions and ask the user to confirm the shared understanding.
Do not implement the plan before that confirmation.
