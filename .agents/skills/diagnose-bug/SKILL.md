---
name: diagnose-bug
description: Diagnose a reported bug through reproduction and evidence. Use to investigate symptoms, test possible causes, and report findings without implementing a repair.
---

# Diagnose a bug

Investigate the reported issue and produce a diagnosis report. Do not implement a permanent repair.
Read the task description and previous comments when available.
Read workspace AGENTS.md, CONTEXT.md if present, and relevant architecture decision records (ADRs).
Preserve unrelated work. Redact secrets as `<REDACTED>` and reference credentials through environment variables.
Use available artifact tools for substantial evidence. Cite exact revisions in the report.

## Diagnosis

1. Establish the reported symptom and expected behavior. Create a repeatable check that exercises the actual failing path before testing possible causes. Use a failing test, HTTP or command-line replay, browser assertion, or minimal diagnostic harness. Run the check. Record the command, redacted output, and environment assumptions. Check the specific symptom, not only whether the process crashes.
2. Repeat the reproduction. Reduce inputs and steps while retaining the failure. For intermittent bugs, record attempts and the failure rate. Control random inputs where possible and increase reproduction frequency. For performance bugs, measure a baseline first.
3. List possible causes and a check that can disprove each cause. Test one variable at a time. Use debugger inspection or targeted probes. Give temporary logs a unique `[DEBUG-...]` prefix.
4. Record observed results and state which possible causes the evidence supports or contradicts. Identify checks that remain incomplete. A reproduced symptom does not prove its cause. Use reversible diagnostic experiments when needed.
5. Remove your temporary instrumentation and experiments without reverting other changes. Retain useful reproduction tests or clearly identified diagnostic harnesses. Document their commands and expected failures.

## Diagnosis report

Begin with **Issue summary**. Use two or three short sentences, with a maximum of 60 words.
State the reported symptom, expected behavior, and known trigger or affected scope.
Identify material uncertainty. Separate reported behavior from verified observations.
Keep causal findings and experiment details in the supporting report.

Then include these items:

- Reproduction command and observed result.
- Minimal scenario.
- Possible causes and experiment results.
- Evidence locations and exact revisions.
- Retained diagnostic files and their use.
- Limitations and the next diagnostic action, or a statement that diagnosis is complete.

Link detailed evidence instead of repeating logs. Report observed evidence without private reasoning.

## When reproduction is unavailable

Document attempts and missing evidence or access.
Inspect the code and mark each evidence-supported lead as **unconfirmed**.
Give a check that can disprove each lead. Do not claim a confirmed cause without supporting evidence.
Request missing information when no useful independent work remains. Never invent successful commands or reproduction results.

## Human feedback

Use the host application's feedback mechanism when available. Otherwise, ask a specific question with enough context for an answer.
State what information is missing and which diagnostic step needs it.
If the host pauses work for feedback, stop the run after the request succeeds.
