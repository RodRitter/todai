<div align="center">

# Todai

### Your tasks. Your agents. Your machine.

Give your coding agents a place to work.<br>
Turn an idea into a task, take it through review, and keep what your team learns.

**Codex CLI & Claude Code · Custom workflows · Workspace chat · Project memory**

[Try Todai](#try-todai) · [Read the guide](docs/user-guide.md)

</div>

<p align="center">
  <a href="docs/images/demo/01-product-delivery.png">
    <img src="docs/images/demo/01-product-delivery.png" width="560" alt="Product delivery board with tasks, assigned agents, and status badges across four workflow columns.">
  </a>
  <br>
  <em>From planning to review, each task has a place.</em>
</p>

## From idea to reviewed work

Todai is a local workspace for developers who use AI agents. Bring your project folder and your installed coding tools.

- **Start with a conversation.** Use workspace chat to explore an idea, read project context, and create or update tasks. Tag skills for specific work.
- **Build your team.** Give agents their own roles, instructions, models, effort levels, and permissions. Assign them to workflow columns.
- **Set the pace.** Run each stage yourself or enable automatic execution and movement. Answer agent questions and mention agents in task comments.
- **Review the result.** Enable task worktrees to keep changes on separate Git branches. Review changes before moving a task to completion.
- **Keep the knowledge.** Enable **Commit to memory** on a column to capture project decisions and practices in shared workspace memory. Search, correct, or retire records as the project changes.

<table>
  <tr>
    <td align="center" width="50%">
      <a href="docs/images/demo/02-task-detail.png"><img src="docs/images/demo/02-task-detail.png" width="280" alt="Task details with workflow controls, a description, and acceptance criteria."></a>
      <br>
      <strong>Define the work</strong><br>
      Keep the task scope and acceptance criteria together.
    </td>
    <td align="center" width="50%">
      <a href="docs/images/demo/03-task-activity.png"><img src="docs/images/demo/03-task-activity.png" width="280" alt="Task activity with an agent result and a review conversation."></a>
      <br>
      <strong>Follow the review</strong><br>
      Read agent results and discuss the next step.
    </td>
  </tr>
</table>

## More than a task board

- **Shared artifacts.** Keep documents, images, files, and links in a workspace library. Agents can read, create, and edit artifacts during their work.
- **Visible usage.** Track tokens and estimated credits by task, model, and activity.
- **Separate projects.** Switch between workspaces with their own boards, agents, and memory. Import and export configurations to reuse your setup.
- **A story of your progress.** Turn Git history into a newspaper-style Dev Journal for a selected branch and date range.

<table>
  <tr>
    <td align="center" width="50%">
      <a href="docs/images/demo/04-workspace-chat.png"><img src="docs/images/demo/04-workspace-chat.png" width="280" alt="Workspace chat with a release plan, board summary, and next steps."></a>
      <br>
      <strong>Plan through conversation</strong><br>
      Discuss the next release in workspace chat.
    </td>
    <td align="center" width="50%">
      <a href="docs/images/demo/05-dev-journal.png"><img src="docs/images/demo/05-dev-journal.png" width="280" alt="Dev Journal with newspaper-style stories about project changes."></a>
      <br>
      <strong>Read the project story</strong><br>
      Browse recent changes in the Dev Journal.
    </td>
  </tr>
</table>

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

See the [prompt template index](src/templates/prompts/README.md) for task agents, memory, dev journal, chats, and shared policies.
