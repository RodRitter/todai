# Prompt templates

This directory contains the built-in agent prompts and shared instructions.
Edit these files to change the default prompts. Runtime services supply task data and settings.

| Template | Purpose |
| --- | --- |
| [task-agent.ts](task-agent.ts) | Task agents, replies, task chats, and memory run context. Includes approval, feedback, worktree, and recovery instructions. |
| [memory.ts](memory.ts) | Memory review instructions and the required JSON response. |
| [dev-journal.ts](dev-journal.ts) | Adds the writing policy and request data to the dev journal prompt. |
| [workspace-chat.ts](workspace-chat.ts) | Workspace chat instructions and conversation titles. |
| [intent.ts](intent.ts) | Selects agents for comment replies and task chat responses. |
| [starter-agents.ts](starter-agents.ts) | Default Planner, Builder, and Reviewer profiles and instructions. |
| [text-refinement.ts](text-refinement.ts) | Refines selected task text. |
| [jira-import.ts](jira-import.ts) | Reads one Jira ticket into a task draft. |
| [image-generation.ts](image-generation.ts) | Generates an image from a supplied specification. |
| [output-policy.ts](output-policy.ts) | Shared language, Markdown, citation, and report rules. |
| [artifact-policy.ts](artifact-policy.ts) | Shared artifact publication rules. |

TypeScript templates export strings or functions. These functions combine instructions with runtime data.
The dev journal service reads [the skill prompt](../../../.agents/skills/git-journal/dev-journal.md) before each generation.
Existing server and domain modules retain exports for their callers.

Custom agent instructions and column instructions remain in workspace settings.
Saved agent profiles do not change when you edit the starter templates.
Task templates receive these saved instructions through the run request.

Before changing prompt text, read [Agent output formatting](../../../docs/agent-output-formatting.md).
Run `npm test` and `npm run typecheck` after changes.
