# Todai user guide

[← Back to the README](../README.md)

For installation and your first task, see the [quick start](../README.md#try-todai).

## Workspaces and task execution

Add another named workspace in **Settings → Workspace → Add workspace**, then switch using the sidebar selector. Each workspace has its own tasks, agents, columns, assignments, and default executor. Selection lives in the browser URL, so separate tabs can work independently. Switching clears unsaved drafts and leaves queued and active runs in their original directories.

Task automation is opt-in. Enable **Auto-run** to start the assigned agent when a task enters a column. Enable **Auto-workflow** to move to the next column after a successful run; the next agent waits for **Run** unless Auto-run is also enabled. Save task edits before pressing Run.

New boards start with **To do**, **In progress**, **In review**, and **Done**. Customize them in **Settings → Board**.

In a task’s Activity tab, write a rich text comment and type **@** to select agents. Comments without mentions stay as context. A lightweight intent agent selects which tagged agents are being asked to respond and orders their replies; agents mentioned only as context do not respond. For example, “@Reviewer what do you think of @Implementor's comment?” asks only Reviewer to reply. Each responding agent sees earlier responses. The intent agent uses the default executor with `gpt-6-luna` (Codex) or `haiku` (Claude), at low effort. If intent detection fails, no replies start; post the comment again to retry. Comment replies keep the task in its current column.

Open a saved task’s **Activity** tab to read the agent’s comments and results. The comments appear directly in the tab.

The header’s execution indicator shows the active agent, task, and workspace, along with queued jobs across workspaces. **Stop current run** terminates the agent and its commands, preserves saved files and history, and pauses the queue across all workspaces. The pause survives app restarts. **Run again** on a stopped task requests a new run using saved work and history; **Resume queue** is a separate action. Other queued requests remain queued, and requests for a stopped task wait until you explicitly run it again.

To change a workspace directory, stop the running agent or use **Pause queue** in the header. Save the directory in **Settings → Workspace**, then choose **Resume queue**. If queued jobs still reference an old directory, confirm their new destinations; cancelling leaves the queue paused. Explicitly running a stopped task uses the current workspace directory.

Use **Archive this workspace** in Settings when it has no running or queued jobs. Archived workspaces leave the selector but retain their tasks, history, configuration, and files. Restore them from Settings; when no active workspaces remain, the app offers creation and restoration.

Agents run one at a time. Keep the server running while they work. Todai is designed for a persistent local Node.js process on macOS or Linux.

## Task statuses

A task has two separate status fields:

- **Board status** (`status`) selects the workflow column. Default columns are **To do**, **In progress**, **In review**, and **Done**.
- **Agent status** (`agentStatus`) supplies the task badge. Todai sets this field from execution events.

Column names are configurable. Moving a task into **In review** does not create a separate agent status.

### Active agent statuses

| Badge | When Todai sets it | What to do next |
| :--- | :--- | :--- |
| **Not started** | A task is created, or its execution state is reset without a queued run. | Assign a column agent, then select **Run** when ready. |
| **Queued** | A run is requested and has not started. | Keep the server running. Resume the queue if it is paused. |
| **Running** | The executor claims a queued run. | Follow the task, or stop the run if necessary. |
| **Complete** | A run finishes successfully, with no pending feedback or queued follow-up run for the task. | Read the result and decide whether to continue the workflow. |
| **Waiting** | An agent requests feedback, or the task still has a pending feedback request. | Answer the request in **Activity** to queue the continuation. |
| **Failed** | A run fails, with no pending feedback or queued follow-up run taking precedence. | Read the error, correct the cause, and retry when ready. |
| **Interrupted** | A run is interrupted, such as after a column move or an app shutdown. | Check the saved work before starting another run. |
| **Stopped** | You stop a running task or cancel its queued run. Removing a pending feedback request can also set this badge. | Select **Run again** when ready to continue the task. |

**Complete describes a run, not the whole task.** A successful build can move a task to **In review** while its badge remains **Complete**.
The next agent starts only when you select **Run**, unless **Auto-run** is enabled.
Moving a task can preserve its previous completion or failure badge.

**Queue pause is a separate control.** Pausing the queue does not assign a new task badge.
Queued tasks remain queued until execution can continue.
The header shows the queue state across workspaces; each card shows its own agent status.

### Review task changes

Task worktrees are off by default. In **Settings → Workspace**, enable **Use task worktrees** for each workspace that needs isolation.
When off, agents edit the existing directory and leave changes uncommitted. Todai does not create worktrees or commit completed tasks.
Existing worktrees remain intact, and cleanup stops while the setting is off. Stop agents and wait for chats before changing this setting.

When enabled, Git tasks use a separate worktree. Agents receive instructions to leave their changes unstaged unless you explicitly request a Git operation.
Automatic workflow stops before the column with **Commit to memory** enabled for these tasks. Review the changes, then move the task to that column yourself.
Moving a task to **Commit to memory** does not clean up its worktree.
In the task, open **Branch and worktree actions** and select **Clean up worktree**.
This action commits changes, removes the worktree and its caches, and retains the local branch.
Wait for queued agents, running agents, and task chats to finish before cleanup.

With worktrees enabled, select **Merge branch** in the same menu to merge the task into another local branch.
The target defaults to the workspace’s checked-out branch. You can select another existing local branch.
**Merge and clean up** commits task changes, switches the workspace to the target, and attempts the merge.
After success, Todai removes the task worktree and source branch. Ignored files and caches are also removed.
Commit or stash workspace changes first. If a conflict occurs, Todai attempts to abort the merge and keeps the task branch.
After a merge, you can continue chat and agent work without resetting the task.
Chat and activity initialization do not create worktrees. Agents first inspect files without code write access.
When an agent needs authorized code changes, it requests a code workspace and continues there.
After a merge, this worktree starts from the current workspace branch. Task history remains available.
Archiving or resetting a task removes its worktree and local task branch, including uncommitted changes.
If cleanup fails, the operation stops and preserves the task history. Correct the reported problem, then retry.

Select **Open in VS Code** beside the task branch to open an active worktree. Use Source Control to inspect the changes.
Select **Copy path** to use the worktree in another tool. VS Code must be installed on the same computer as Todai.
Your browser can ask permission to open VS Code. The action uses the [VS Code project URL format](https://code.visualstudio.com/docs/configure/command-line#_opening-vs-code-with-urls).

The [Works best with](../README.md#works-best-with) section in the README explains the supported local tools.

### Screenshot example

The README screenshot shows a sample release board with no active run:

- Planned tasks have not started.
- One implementation task needs feedback; another was stopped before execution.
- Completed builds are in **In review**, ready for the reviewer.
- Reviewed tasks are in **Done** with completed runs.

For documentation screenshots, use a separate sample database and the normal task execution transitions.
Use only the active badges listed above. Keep the header, task badges, run records, and feedback requests consistent.
Do not assign badge values directly in SQLite to create a screenshot.

## Data and configuration

Data is stored in `.todai/tasks.sqlite`. Set `TODAI_DB_PATH` to use another database file. Preserve the database to keep your tasks, profiles, settings, and task history across restarts.

The agent workspace is configured separately in Settings. Configuration exports include selected agents, columns, and assignments; they do not include tasks or workspace paths.

Settings tabs can be linked directly with `/settings?tab=general`, `/settings?tab=workspaces`, `/settings?tab=board`, or `/settings?tab=executors`.

Changing the default executor only affects new agent forms. Existing profiles and queued runs retain their executor. Codex sandbox modes and Claude permission modes have different meanings; the agent editor shows the available choices for each tool. Claude runs deny unresolved permission prompts and report denied actions as failures. Connection tests make a small model request; refreshing installation and sign-in status does not.

## Artifacts

Open **Artifacts** in the sidebar. **Create artifact** opens a document modal; its adjacent dropdown offers **Document** and **Image**. Documents use the same rich-text Markdown editor as task descriptions. Images accept PNG, JPEG, GIF, WebP, AVIF, and BMP uploads. Plain text and Markdown are grouped as documents. Search the workspace collection and filter by type or creator. Existing files and external links remain available, and agents can still publish them. Creator names are descriptive labels entered by the publisher.

Stored content is limited to **20 MiB per artifact**. The database stores document content and metadata together. Back up `.todai/tasks.sqlite` (or `TODAI_DB_PATH`) to preserve artifacts. Uploading copies the file bytes. Changes to the original file do not affect the artifact. External links store only their URL and metadata.

Use **Edit** to change an artifact. Select **Save changes** to replace its content and metadata. The artifact keeps its ID and creation date. Artifacts have no revision history.

**Archive** removes an artifact from normal discovery. Select **Archived artifacts** to find it again. Archived content remains available for reading and download.

In task details, the **Artifacts** tab lists artifacts linked through comments, the task description, or chat. Add links in those contexts. The Artifacts tab has no manual add control.

Use the **paperclip** in a task description, comment, or reply to upload files. Files attach to the whole description or comment. They appear as file rows, not inline links, and do not appear in the artifact library. Use **#** separately to link workspace artifacts.

Select **Upload files** to choose one or more files. Comments can contain attachments without text. Removing a file row removes its association without changing the description or comment text. A failed comment submission keeps its attachments for retry.

Task links and comment attachments open the current document. Removing a task link keeps comment attachments intact. Deleting a task preserves its artifacts. Use **Linked task** in the library to filter artifacts by task links and comment references.

Type **#** in the comment editor to search artifacts and insert a citation. Hover or focus a saved citation to see its title and type. Click the citation to open the document. Agents use `[Artifact title](#artifact/ARTIFACT_ID)`. Old links with a revision ID also open the current document. Repeated citations share one association per comment and artifact.

Open an artifact to preview its content. Text and Markdown are readable, raster images display inline, and PDFs have page controls. PDF pages render with PDF.js without document scripts or interactive forms. Unsupported files offer metadata and downloads. External links show metadata and an action to open the URL. Empty, unavailable, or damaged content has an explanatory state.

During a run, Codex and Claude receive workspace-scoped artifact tools. Agents can create and edit documents, upload files, save external links, search artifacts, and manage task links. The starting prompt includes attachment metadata and up to 32,000 characters of extracted text. Attachments on the triggering comment have priority, followed by task attachments and earlier comments. Agents can read more text in sections and inspect JPG or PNG images. Discussion-only chats receive the same bounded text without tool access.

Saved artifacts record their task and run and appear in the library immediately.

File reading supports DOCX text, text-based PDFs, UTF-8 TXT, Markdown, JPG, and PNG. Scanned pages, embedded images, and document layout are not extracted. The upload menu shows **Text ready**, **Image ready**, **Download only**, or **Reading failed**. Use the information buttons for details. Other formats remain available for download.

Document reading stops after 10 seconds, 1,000,000 characters, or 200 PDF pages. The system marks incomplete content. Agents receive images resized to a maximum of 1536 pixels per side. Images above 40 million pixels cannot be read. These limits do not change the stored original. Extracted text is cached and refreshed when the file changes.

Agents can nominate documents for their final handover or feedback request. The system saves attachments with the comment and removes duplicate references. Tools expire when execution ends or is interrupted. Saved work survives failure or interruption. Nominations do not attach to failure or interruption notices. The tools cannot archive artifacts or choose a different workspace, task, creator, or run.

## Column instructions

In **Settings → Board**, select a board. Select a column’s **Configure** button to edit its name and custom instructions.
On the task board, hover over a column name and select its edit button to open the same settings.
The edit button also appears on keyboard focus and touch devices.
Instructions supplement the agent’s reusable instructions. They apply to task runs and agent replies in that column.
Todai captures the instructions when each run starts and keeps that copy in the run record.
Changes affect queued runs when they start. Changes do not affect an active run.
Instructions remain with a column when it is renamed or reordered. Configuration exports include them.

Use the instructions to describe the stage’s purpose, required work, verification steps, and expected handover.
For example: “Review the changes against the task requirements. Run the relevant tests. Report findings, test results, and unfinished work.”
Instructions guide the agent. They do not change Auto-run, Auto-workflow, or the agent’s permissions.

## Workspace memory

Open **Memory** in the sidebar to search accepted entries. Each accordion row shows a title and category. Expand a row to read its statement, scope, source, and revision. Results show 20 entries per page. Use **Previous** and **Next** to change pages. A new search returns to the first page. Select **Refresh** to load changes accepted elsewhere.

Select **Clear memory** to remove all accepted entries and saved memory versions in the current workspace. Confirm the action in the dialog. Clearing also cancels pending memory reviews. Task comments and other workspaces remain unchanged. This action cannot be undone.

Workspace memory stores accepted terms, practices, decisions, and preferences. All boards in the same workspace share this memory. Other workspaces have separate memory.

To review a single task, open its **Task actions** menu and select **Commit to Memory**.
Todai queues a memory review and keeps the task in its current column. This action does not require a column agent or a column setting.
Wait for active runs to finish and answer pending feedback before starting the review.

To enable automatic review:

1. Open the column settings from the board or the board settings editor.
2. Enable **Commit to memory**.
The setting saves automatically. The column shows **Commit to memory** in place of its assigned agent.

Each board can have at most one column with **Commit to memory** enabled. Enabling another column unmarks the previous column in the same save. Disable the current switch to stop automatic memory reviews. Renaming or reordering a column preserves its setting. Existing tasks do not receive reviews when this setting changes.

When a task enters the column with **Commit to memory** enabled, Todai queues a built-in memory review. This review replaces the assigned column agent while **Commit to memory** is enabled. It uses the workspace's default executor and requires no separate agent assignment. It runs for manual moves and automatic workflow moves, including tasks with automatic agents disabled. The global execution pause still applies.

The reviewer searches recorded memory and automatically saves supported entry additions, changes, and removals. It posts a short change count on the task. No approval feedback is required.

These updates do not move the task. If there is no useful change, Todai posts **No memory changes recorded**. If a review fails, select **Commit to Memory** from the task menu to retry it. Revision checks prevent stale changes from overwriting newer entries.

Agents with tools can search memory and read selected entries. Search returns short excerpts; reading returns exact content and revisions. The reviewer has only read-only memory tools. Memory does not grant permissions or override current instructions.

Old pending memory approvals are cancelled and replaced with fresh automatic reviews. Clearing memory cancels these reviews too.

### Memory search and record maintenance

Memory records have a short summary and optional details of up to 12,000 characters. Keep critical exceptions in the summary or scope. Agents can read the details and original source tasks through the memory tools.

Search ranks matching words and a local list of related concepts. For example, a search for “login” can find “authentication”. Search also includes detailed evidence. This is deterministic concept matching, not embedding-based semantic search.

Automatic task context uses an 8,000-character budget for record summaries. Set `TODAI_MEMORY_CONTEXT_CHARACTERS` to change this budget, from 0 to 64,000 characters. Agents can retrieve more records through the memory tools. Run history lists records supplied during setup and records read through those tools. These events show access, not proof that a record influenced a decision.

Use the memory page to correct records, mark them for review, inspect history, or retire them. The **Include retired records** control gives access to retired history. Review flags exclude records from automatic context. The page marks records older than 180 days for a source check; age alone does not invalidate a record.

Memory rejects normalized duplicates. Different statements with the same title and scope trigger review flags on both records. This detects likely conflicts, not every contradiction. An explicit replacement can retire the previous decision and preserve its history. Clear memory deletes these saved versions too.

## Archived tasks and references

Select **Archive** from the task actions menu to remove a task from its board. Its ID, comments, chats, artifacts, usage, and task history remain stored. Tasks with queued or running work must finish or stop before archiving.

Select **Copy Ref** to copy a reference based on the task ID. References use `[Task ID](#task/ID)`. They open a read-only task page, including archived tasks. Existing local task links continue to resolve. Archived tasks cannot be edited or reused as new tasks.

## Workspace cleanup

Open **Settings → Workspaces → Cleanup** to remove old archived records from the current workspace.
Choose a retention period of 30, 90, or 180 days. The default is 90 days.
Select **Preview cleanup** to inspect removal counts, record lists, and reasons for keeping records.
Select **Remove eligible records**, then confirm permanent removal. Cleanup also removes the associated task history and retired memory versions.

Cleanup keeps active records and records needed by retained content, including references from other workspaces.
An isolated archived group can be removed even when its records reference each other.
Active memories keep their source evidence. Cleanup checks supported text artifacts, but does not scan binary files, repository files, or external documents.
Stop active runs and chats and clear queued runs before cleanup. Tasks with unresolved worktree records remain available.
If records change after the preview, generate a new preview before removal. Previews expire after 15 minutes.

Existing artifacts and retired memories with unknown archive dates start their retention period when this feature is installed.
Cleanup preserves usage totals and task-number reservations. SQLite reuses freed space; cleanup does not shrink the database file.
