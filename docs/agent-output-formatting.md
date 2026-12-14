# Agent output formatting

## Writing contract

The local language reference is [Common writing rules](writing-rules.md). The authoritative output policy lives in `src/templates/prompts/output-policy.ts`. `agentPrompt` includes that policy in every task and reply run. Read both before changing agent comments, feedback text, handovers, or prompt formatting. Intent classification retains its machine-readable protocol.

The shared policy supplies writing rules directly to runtime agents, including workspace chats. These agents do not need Todai's documentation in their project workspace.

User-facing content is Markdown, including the `question` and `recommendation` values in the `request_feedback` MCP arguments or the legacy feedback JSON envelope. Formatting never changes execution or approval semantics.

## Supporting artifacts

The [artifact publication policy](../src/templates/prompts/artifact-policy.ts) controls when agents publish supporting documents.
Task prompts, reply prompts, enabled task chats, and the publication tool share this policy.
Use linked artifacts when supporting details would make a comment too long or disrupt its structure.
Keep the result and information needed for a decision in the comment.

For example, keep the test result visible and link to detailed evidence:

```markdown
The import now preserves task IDs. All import tests passed.
See the [verification report](#artifact/ARTIFACT_ID) for test cases and selected output.
```

Replace `ARTIFACT_ID` with the ID returned by successful publication.

## Images in comments

Use `generate_image` to create an image or mockup from a title and visual prompt.
The tool uses the installed Codex CLI and its current login. It saves one PNG as an artifact and returns its ID.
Do not publish the generated image again. Generation requires Codex image access and remains subject to account limits.
Task chats must have tools enabled. Memory review runs cannot generate images.
The usage log records the Codex text call; it does not measure separate image generation charges.

Publish existing images and mockups as file artifacts. Set the correct image media type and filename.
Use a descriptive inline link, such as `[Settings mockup](#artifact/ARTIFACT_ID)`.
Comments, task chats, and workspace chats show referenced image artifacts once in a grid below the message text and file attachments.
Inline links and image previews open the artifact preview modal.
Do not put image Markdown, temporary URLs, local paths, or base64 data in comment text.

## Presentation contract

Apply these rules when implementing or changing output surfaces. They specify the intended presentation; adding prompt instructions alone does not implement new UI components.

- Render message bodies and feedback fields through the shared `Markdown` component. Preserve headings, lists, inline code, fenced blocks, and links when displaying or copying content.
- Present external references beside their supported claims using the [shadcn Inline Citation pattern](https://ui.shadcn.com/docs/ai-elements/base/inline-citation). Keep the Markdown link as the portable source; the renderer owns the compact citation trigger and source preview. Show the source title and hostname, with a keyboard- and touch-accessible link. Preview content must come from available source metadata, not invented summaries. Preserve internal artifact links.
- Organize supporting execution detail with shared shadcn-style components, adapted to the app's Radix primitives. Use `Trace` and `TraceCollapsible` for run history; use an accordion for independent detail sections when appropriate. Extend shared components with typed variants instead of styling each message separately.
- Follow the [Terminal pattern](https://ui.shadcn.com/docs/ai-elements/base/terminal): show the command and recorded status in the trigger, with output in a code block inside the collapsible body. Preserve output whitespace and provide a bounded scrolling area for long logs. A failed command must remain identifiable while collapsed.
- Follow the [Subagent pattern](https://ui.shadcn.com/docs/ai-elements/base/subagent): show the agent/task and recorded status in the trigger; put the assignment, nested activity, and result inside. Show model, tools, and duration only when recorded. Keep nested results mounted across collapse.
- Keep the outcome, blockers, feedback question, recommendation, and required next action visible. Collapse supporting detail, not information needed to make a decision. Preserve user expansion choices while updates arrive and provide keyboard operation and visible focus.
- Store prose as Markdown and execution details as structured run data. Agents must not generate JSX or HTML to request a component. Raw logs remain literal text in code blocks.

## Examples

### Handover

````markdown
Fixed the save error when a task title is empty.

## Changes

- Validate `title` before saving in `src/server/task-store.ts`.
- Return a clear validation message to the caller.

## Verification

- `npm test`: passed.
- Manual browser check: not run.
````

### Feedback fields

The following are Markdown field values; the transport still serializes them as valid JSON.

**Question**

```markdown
Should the import replace existing tasks or keep both versions?

1. Replace matching tasks by `id`.
2. Keep both versions with new IDs.
```

**Recommendation**

```markdown
Replace matching tasks by `id` to avoid duplicates. Tasks absent from the import remain unchanged.
```

### External evidence

```markdown
Terminal output can sit inside a collapsible trace. [shadcn Terminal](https://ui.shadcn.com/docs/ai-elements/base/terminal)
```

## Review checklist

- The answer or decision is visible first, and each section adds useful information.
- Lists, code spans, fenced snippets, and inline citations render correctly in Markdown.
- Reported results match recorded evidence; material limitations remain visible.
- Long supporting details use artifacts with descriptive links inside the comment.
- Feedback retains valid JSON with Markdown string values.
- UI changes follow `docs/design-guidelines.md`, including shared variants, accessibility, Storybook examples, and verification.

## Feedback controls

Agents use the `todai_artifacts.request_feedback` MCP tool to request Human feedback.
Set `responseType` to `approval` for a specific proposal with Approve and Reject buttons.
Set `responseType` to `text` when the agent needs a written answer.
Supply a nonempty `question` and `recommendation` in Markdown.
After the tool succeeds, stop work and end the run.
The selected answer is saved as `Approved` or `Rejected` and resumes the same agent.
A rejected proposal does not authorize changes.
Existing JSON feedback requests without `responseType` continue to use text feedback.

This feedback presentation rule takes precedence over question layouts in role instructions and skills.
Keep the skill questions and recommendations, but send them through the structured feedback fields.
For multiple questions, set `responseType` to `questionnaire`.
Use `question` for the introduction and `recommendation` for the overall recommendation.
Supply at least two objects in `questions`, each with a Markdown `question` and optional `recommendation` hint.
The UI shows each hint above its answer field. Hints do not fill or submit answers.
The Human must answer each question. The saved reply pairs each question with its answer.
Include the same fields in the fallback JSON envelope.

## Saved progress and recovery

Task and reply agents use `todai_artifacts.get_progress` to read saved progress.
Use `update_progress` to save a checklist, partial comment, recovery summary, or next action.
Supply the current `revision`. If the revision changed, read progress again before retrying.

The `body` field replaces the same progress comment. The final response replaces that comment with the result.
Comment updates preserve replies and the original creation time. Failed runs preserve the latest saved text.
Feedback requests replace the active progress comment. Answers remain in its reply thread and preserve the questions and recommendations as gray Markdown quotes. Each answer appears below its question. Later progress updates replace the request and preserve its replies and approval record.

Use stable goal IDs and these states: `pending`, `in_progress`, `complete`, and `blocked`.
Update each goal when its verified result changes. Record facts, checks, blockers, and next actions. Do not record private reasoning.
The Goals Trace shows saved goal states. A completed checklist does not complete the task or move it to another column.

Select **Resume** beside the agent comment to continue the latest eligible failed, interrupted, or stopped attempt.
The new attempt receives saved progress and the previous attempt's execution history.
The agent must inspect workspace changes and verify uncertain results before repeating an operation.
Recovery retains previous attempts and uses current agent permissions. It does not restore the executor's conversation session.
Failed reply runs pause the remaining reply sequence until recovery completes.

Recovery prompts include the last 40 activity steps and up to 10 recent failed or interrupted steps.
Long titles and output use marked excerpts. The stored activity remains complete.
Saved progress and the previous summary remain unchanged. Omitted activity does not establish success or approval.
Codex task runs check input size before launch. If protected context still exceeds 1,000,000 characters, the run reports a size error.
Move long reference text into artifacts to reduce input. Do not remove instructions or approval records to fit the limit.

Each agent comment shows one execution trace and its goals checklist. Recovery updates that same comment.
Keep completed execution details collapsed. Do not add a separate Run history section to task activity.
Trace bodies scroll within 24rem or half the viewport height, whichever is smaller.
Completed activity traces initially show the latest 100 steps. The earlier-steps control adds up to 100 steps per selection.
Live activity traces show the latest five steps. Opening a trace for the first time mounts its content.
