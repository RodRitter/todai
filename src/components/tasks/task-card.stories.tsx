import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { TaskCard } from "./task-card";
import { exampleTasks } from "./task.fixtures";
import type { RunHistoryEntry } from "@/domain/execution";

let runningStartedAt: string;

const meta = {
  title: "Tasks/Task card",
  component: TaskCard,
  tags: ["autodocs"],
  parameters: { layout: "centered" },
  decorators: [
    (Story) => (
      <div className="w-80 max-w-full">
        <Story />
      </div>
    ),
  ],
  args: {
    task: exampleTasks[0],
    loadActivity: async (): Promise<RunHistoryEntry[]> => [],
    onEdit: fn(),
    onDragStart: fn(),
    onDragEnd: fn(),
  },
} satisfies Meta<typeof TaskCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("TASK-1")).toBeVisible();
    await expect(within(canvasElement).getByText("13 credits")).toBeVisible();
  },
};
export const Dark: Story = { globals: { theme: "dark" } };
export const Blocked: Story = { args: { task: exampleTasks[0] } };
export const LongTitle: Story = {
  args: {
    task: {
      ...exampleTasks[0],
      title:
        "Coordinate the design review and prepare all outstanding tasks for the upcoming release",
    },
  },
};
export const Running: Story = {
  beforeEach: () => { runningStartedAt = new Date(Date.now() - 65000).toISOString(); },
  args: {
    task: exampleTasks[2],
    loadActivity: async () => [{
      id: "current-run", agentName: "Builder", status: "Running",
      createdAt: runningStartedAt,
      startedAt: runningStartedAt,
      finishedAt: null, summary: null,
    }],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/^01:0\d$/)).toBeVisible();
    await expect(canvas.queryByText("Running")).not.toBeInTheDocument();
    await expect(canvas.queryByText(/Builder/)).not.toBeInTheDocument();
  },
};
export const RunningDark: Story = { ...Running, globals: { theme: "dark" } };
export const RunningWithoutStartTime: Story = {
  args: { task: exampleTasks[2] },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("--:--")).toBeVisible();
  },
};
export const RunningLoadFailure: Story = {
  ...RunningWithoutStartTime,
  args: { task: exampleTasks[2], loadActivity: async () => { throw new Error("Unavailable"); } },
};
export const Paused: Story = { args: { task: exampleTasks[1] } };
export const Review: Story = { args: { task: exampleTasks[3] } };
export const LongContent: Story = {
  args: {
    task: {
      ...exampleTasks[0],
      title: "Coordinate the design review and resolve every outstanding accessibility and layout issue before the upcoming release",
      description: "Review the board with the team, capture the remaining questions, and document the decisions. Include keyboard navigation, narrow screens, and all execution states in the final review.",
    },
  },
};
export const NarrowLongContent: Story = {
  ...LongContent,
  decorators: [(Story) => <div className="w-52"><Story /></div>],
};
export const UnbrokenTitle: Story = {
  args: { task: { ...exampleTasks[0], title: "InvestigateVeryLongUnbrokenTaskIdentifiersAndEnsureTheyNeverOverflowTheColumnBoundary" } },
};
export const Dragging: Story = { args: { isDragging: true } };
export const WithComments: Story = {
  args: {
    task: {
      ...exampleTasks[3],
      comments: [{
        id: "comment-1",
        taskId: exampleTasks[3].id,
        body: "Ready for review.",
        createdAt: "2026-11-17T08:00:00.000Z",
      }],
    },
  },
};
export const CommentBadgeActivation: Story = {
  ...WithComments,
  play: async ({ canvasElement, args }) => {
    const badge = within(canvasElement).getByRole("button", { name: "1 comment" });
    await userEvent.click(badge);
    await expect(args.onEdit).toHaveBeenCalledTimes(1);
    await expect(args.onEdit).toHaveBeenLastCalledWith(args.task, "activity");
    badge.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    await expect(args.onEdit).toHaveBeenCalledTimes(3);
    await expect(args.onEdit).toHaveBeenLastCalledWith(args.task, "activity");
  },
};
export const KeyboardActivation: Story = {
  play: async ({ canvasElement, args }) => {
    const card = within(canvasElement).getByRole("button");
    card.focus();
    await userEvent.keyboard("{Enter}");
    await expect(args.onEdit).toHaveBeenCalledWith(args.task);
  },
};

export const NoCreditUsage: Story = { args: { task: { ...exampleTasks[0], creditUsage: { credits: 0, calls: 0, priced: 0, pending: 0 } } } };
export const PendingCredits: Story = { args: { task: { ...exampleTasks[0], creditUsage: { credits: 0, calls: 1, priced: 0, pending: 1 } } } };
export const UnavailableCredits: Story = { args: { task: { ...exampleTasks[0], creditUsage: { credits: 0, calls: 1, priced: 0, pending: 0 } } } };
export const PartialCredits: Story = { args: { task: { ...exampleTasks[0], creditUsage: { credits: 12.34, calls: 2, priced: 1, pending: 1 } } } };

export const WithAttachments: Story = {
  args: {
    task: {
      ...exampleTasks[3],
      attachments: [{ attachmentId: "file-1" }],
      comments: [{
        id: "comment-files",
        taskId: exampleTasks[3].id,
        body: "Files for review.",
        createdAt: "2026-11-17T08:00:00.000Z",
        attachments: [{ attachmentId: "file-1" }, { attachmentId: "file-2" }],
        artifacts: [{ artifactId: "linked-artifact" }],
      }],
    },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "1 comment" })).toBeVisible();
    const badge = canvas.getByRole("button", { name: "2 file attachments" });
    await userEvent.click(badge);
    await expect(args.onEdit).toHaveBeenCalledTimes(1);
    await expect(args.onEdit).toHaveBeenLastCalledWith(args.task, "detail");
    badge.focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    await expect(args.onEdit).toHaveBeenCalledTimes(3);
  },
};
export const WithAttachmentsDark: Story = { ...WithAttachments, globals: { theme: "dark" } };
export const WithAttachmentsNarrow: Story = {
  ...WithAttachments,
  decorators: [(Story) => <div className="w-52"><Story /></div>],
};
export const LinkedArtifactsOnly: Story = {
  args: {
    task: {
      ...WithAttachments.args!.task!,
      attachments: [],
      comments: [{ ...WithAttachments.args!.task!.comments![0], attachments: [] }],
    },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole("button", { name: /file attachments?/ })).not.toBeInTheDocument();
  },
};
export const CommentAttachmentOnly: Story = {
  args: {
    task: {
      ...WithAttachments.args!.task!,
      attachments: [],
      comments: [{ ...WithAttachments.args!.task!.comments![0], attachments: [{ attachmentId: "file-2" }] }],
    },
  },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "1 file attachment" }));
    await expect(args.onEdit).toHaveBeenCalledTimes(1);
    await expect(args.onEdit).toHaveBeenLastCalledWith(args.task, "activity");
  },
};

const cardWorktree = {
  repository: "/projects/todai", path: "/projects/todai-worktree",
  subdirectory: "", branch: "todai/task-1", baseBranch: "main", baseCommit: "abc123",
  status: "active" as const,
};
export const WithWorktree: Story = {
  args: { task: { ...exampleTasks[0], worktree: cardWorktree } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("Worktree", { exact: true })).toBeVisible();
  },
};
export const WithWorktreeDark: Story = { ...WithWorktree, globals: { theme: "dark" } };
export const WithWorktreeNarrow: Story = {
  ...WithWorktree,
  decorators: [(Story) => <div className="w-52"><Story /></div>],
};
export const MergedWorktree: Story = {
  args: { task: { ...exampleTasks[0], worktree: { ...cardWorktree, status: "removed", mergedInto: "main" } } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByText("Worktree", { exact: true })).not.toBeInTheDocument();
  },
};
export const RemovedWorktree: Story = {
  ...MergedWorktree,
  args: { task: { ...exampleTasks[0], worktree: { ...cardWorktree, status: "removed" } } },
};
export const CreatingWorktree: Story = {
  ...MergedWorktree,
  args: { task: { ...exampleTasks[0], worktree: { ...cardWorktree, status: "creating" } } },
};
