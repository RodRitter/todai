<div align="center">

# Todai

### Your tasks. Your agents. Your machine.

Give your coding agents a place to work.<br>
Turn an idea into a task, take it through review, and keep what your team learns.

**Codex CLI & Claude Code · Custom workflows · Workspace chat · Project memory**

[Try Todai](#try-todai) · [Read the guide](docs/user-guide.md)

</div>

![Todai workspace with Product delivery, Bug fixes, and Research boards, custom agents, and task status badges.](docs/images/todai-board.png)

## From idea to reviewed work

Todai is a local workspace for developers who use AI agents. Bring your project folder and your installed coding tools.

- **Start with a conversation.** Use workspace chat to explore an idea, read project context, and create or update tasks. Tag skills for specific work.
- **Build your team.** Give agents their own roles, instructions, models, effort levels, and permissions. Assign them to workflow columns.
- **Set the pace.** Run each stage yourself or enable automatic execution and movement. Answer agent questions and mention agents in task comments.
- **Review the result.** Enable task worktrees to keep changes on separate Git branches. Review changes before moving a task to completion.
- **Keep the knowledge.** Completion columns can capture project decisions and practices in shared workspace memory. Search, correct, or retire records as the project changes.

## More than a task board

- **Shared artifacts.** Keep documents, images, files, and links in a workspace library. Agents can read, create, and edit artifacts during their work.
- **Visible usage.** Track tokens and estimated credits by task, model, and activity.
- **Separate projects.** Switch between workspaces with their own boards, agents, and memory. Import and export configurations to reuse your setup.
- **A story of your progress.** Turn Git history into a newspaper-style Dev Journal for a selected branch and date range.

## Try Todai

Requires **Node.js 24+**, **macOS or Linux**, and a signed-in **Codex CLI** or **Claude Code** installation.

```sh
git clone https://github.com/RodRitter/todai.git
cd todai
npm ci
npm run dev
```

1. Open [Todai](http://127.0.0.1:3000).
2. Set your project folder in **Settings → Workspaces**.
3. Check your coding tool in **Settings → Executors**.
4. Assign an agent to a board column.
5. Create a task in that column and select **Run**.

Keep the server running while agents work. Task agents run one at a time.

## Works best with

Use **Git** for optional task worktrees and **VS Code** to open them directly from Todai. Worktrees are off by default. Without worktrees, agents edit your project folder and leave changes uncommitted.

Todai stores its database locally in `.todai/tasks.sqlite`. Agents connect to your AI provider through your installed coding tool.

See the [user guide](docs/user-guide.md) for automation, review and completion, artifacts, memory, backups, and cleanup.
