import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { WorkspaceChatView } from "./workspace-chat-view";
import type { WorkspaceChat } from "@/domain/workspace-chat";
const session: WorkspaceChat = { id: "chat", title: "Plan the review board", tool: "codex", model: "gpt-6.1-sol", effort: "medium", createdAt: "2026-11-25T10:00:00Z", updatedAt: "2026-11-25T10:00:00Z", running: false, error: null, activities: [], messages: [] };
const meta = { title: "Chat/Workspace chat", component: WorkspaceChatView, parameters: { layout: "fullscreen" }, args: {
  chats: [session], session, statuses: [], onSelect: fn(), onCreate: fn(), onRename: fn(), onDelete: fn(), onSend: fn(), onModelChange: fn(), onRetry: fn(),
} } satisfies Meta<typeof WorkspaceChatView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Empty: Story = { play: async ({ canvasElement, args }) => {
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByRole("textbox", { name: "Your chat message" }), "Create a review board");
  await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
  await expect(args.onSend).toHaveBeenCalledWith("Create a review board", { tool: "codex", model: "gpt-6.1-sol", effort: "medium" });
} };
export const ModelSelection: Story = { play: async ({ canvasElement, args }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: /Model:/ }));
  await userEvent.click(await within(canvasElement.ownerDocument.body).findByRole("menuitemradio", { name: "sonnet" }));
  await userEvent.type(canvas.getByRole("textbox", { name: "Your chat message" }), "Hello");
  await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
  await expect(args.onSend).toHaveBeenCalledWith("Hello", { tool: "claude", model: "sonnet", effort: "medium" });
} };
export const ToolResults: Story = { args: { session: { ...session, messages: [{ id: "human", authorRole: "human", authorName: "Human", body: "Create a review board.", createdAt: session.createdAt }, { id: "reply", authorRole: "agent", authorName: "Assistant", model: session.model, body: "Created **Review** with the standard columns.", createdAt: session.createdAt }], activities: [{ id: "tool", turnId: "human", name: "create_board", input: { name: "Review" }, status: "complete", mutation: true, result: { id: "review", name: "Review" } }] } } };
export const Running: Story = { args: { session: { ...ToolResults.args!.session!, running: true, messages: [ToolResults.args!.session!.messages[0]], activities: [{ ...ToolResults.args!.session!.activities[0], status: "running", result: undefined }] } } };
export const Failure: Story = { args: { session: { ...ToolResults.args!.session!, error: "The response failed. The saved board remains.", activities: [{ ...ToolResults.args!.session!.activities[0], status: "error", result: "Move all tasks before deleting this board." }] } } };
export const LongHistory: Story = { args: { chats: Array.from({ length: 30 }, (_, i) => ({ ...session, id: `chat-${i}`, title: `Conversation ${i + 1} with a long name for the workspace` })), session: { ...session, messages: Array.from({ length: 40 }, (_, i) => ({ id: `message-${i}`, authorRole: i % 2 ? "agent" : "human", authorName: i % 2 ? "Assistant" : "Human", model: session.model, body: `Message ${i + 1}: review the configuration and explain the next step.`, createdAt: session.createdAt })) } } };
export const Unavailable: Story = { args: { statuses: [{ tool: "codex", installed: false, signedIn: false, message: "Codex CLI is unavailable." }] } };
export const Narrow: Story = { ...ToolResults, decorators: [(Story) => <div className="max-w-sm"><Story /></div>] };
export const Dark: Story = { ...ToolResults, globals: { theme: "dark" } };
export const EmptyNarrow: Story = { decorators: [(Story) => <div className="max-w-sm"><Story /></div>] };
export const EmptyDark: Story = { globals: { theme: "dark" } };

export const NoConversations: Story = {
  args: { chats: [], session: null },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const workspace = within(canvas.getByRole("region", { name: "Workspace chat" }));
    await expect(workspace.getByRole("heading", { name: "Start a conversation" })).toBeVisible();
    await expect(workspace.getByText("Ask a question or manage agents, boards, and columns.")).toBeVisible();
    await userEvent.click(workspace.getByRole("button", { name: "New chat" }));
    await expect(args.onCreate).toHaveBeenCalled();
  },
};
export const NoConversationsNarrow: Story = { ...NoConversations, decorators: [(Story) => <div className="max-w-sm"><Story /></div>] };
export const NoConversationsDark: Story = { ...NoConversations, globals: { theme: "dark" } };
export const CreatingConversation: Story = { args: { chats: [], session: null, busy: true } };

export const EffortSelection: Story = { play: async ({ canvasElement, args }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("button", { name: "Effort: medium" }));
  await userEvent.click(await within(canvasElement.ownerDocument.body).findByRole("menuitemradio", { name: /^high$/ }));
  await expect(args.onModelChange).toHaveBeenCalledWith({ tool: "codex", model: "gpt-6.1-sol", effort: "high" });
  await userEvent.type(canvas.getByRole("textbox", { name: "Your chat message" }), "Explain this board");
  await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
  await expect(args.onSend).toHaveBeenCalledWith("Explain this board", { tool: "codex", model: "gpt-6.1-sol", effort: "high" });
} };

export const ReplyTooltip: Story = { ...ToolResults, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  const copy = canvas.getByRole("button", { name: "Copy reply" });
  await userEvent.hover(copy);
  await expect(await within(canvasElement.ownerDocument.body).findByRole("tooltip")).toHaveTextContent("Copy reply");
} };

export const ActivityLimit: Story = {
  args: { session: { ...Running.args!.session!, activities: Array.from({ length: 8 }, (_, index) => ({
    id: `step-${index}`, turnId: "human", name: `operation_${index + 1}`, input: { index },
    status: index === 7 ? "running" : "complete", mutation: false,
  })) } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("3+ more")).toBeVisible();
    await expect(canvas.queryByText("operation 1 — complete")).toBeNull();
    await expect(canvas.getByText("operation 8 — running")).toBeVisible();
  },
};

export const FormattedMessages: Story = {
  args: { session: { ...ToolResults.args!.session!, messages: [
    { ...ToolResults.args!.session!.messages[0], body: "Review **these settings**.\n\n- Keep the board.\n- Check `status`." },
    { ...ToolResults.args!.session!.messages[1], body: "## Result\n\nThe board is ready.\n\n1. Open the board.\n2. Check the columns.\n\n```json\n{\"status\": \"ready\"}\n```" },
  ] } },
};

export const FailedOperationTrace: Story = {
  ...Failure,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("An operation failed")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Completed · 1 step" }));
    await expect(canvas.getByText("create board — error")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "create board — error" }));
    await expect(canvas.getByText(/Move all tasks before deleting this board/)).toBeVisible();
  },
};

export const SkillTagging: Story = {
  beforeEach: () => {
    const original = globalThis.fetch;
    globalThis.fetch = async (input, options) => {
      if (String(input).startsWith("/api/references?")) return Response.json({ references: [
        { kind: "skill", label: "$my-skill", path: "/skills/my-skill/SKILL.md", detail: "Workspace skill" },
      ] });
      return original(input, options);
    };
    return () => { globalThis.fetch = original; };
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByRole("textbox", { name: "Your chat message" });
    await userEvent.type(editor, "$my");
    await within(canvasElement.ownerDocument.body).findByRole("option", { name: /\$my-skill/ });
    await userEvent.keyboard("{Enter}");
    await expect(args.onSend).not.toHaveBeenCalled();
    await expect(editor).toHaveTextContent("$my-skill");
    await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
    await expect(args.onSend).toHaveBeenCalledWith(expect.stringContaining("[$my-skill](/skills/my-skill/SKILL.md)"), expect.objectContaining({ tool: "codex" }));
    await expect(canvas.getByRole("textbox", { name: "Your chat message" })).not.toHaveTextContent("$my-skill");
  },
};

export const SendFailureRestoresDraft: Story = {
  args: { onSend: fn(async () => { throw new Error("Send failed"); }) },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("textbox", { name: "Your chat message" }), "Keep this draft");
    await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
    await expect(args.onSend).toHaveBeenCalled();
    await expect(canvas.getByRole("textbox", { name: "Your chat message" })).toHaveTextContent("Keep this draft");
  },
};

export const DeferredActivity: Story = {
  ...ToolResults,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByText("create board — complete")).toBeNull();
    const history = canvas.getByRole("button", { name: "Completed · 1 step" });
    await userEvent.click(history);
    const tool = canvas.getByRole("button", { name: "create board — complete" });
    await userEvent.click(tool);
    const output = canvas.getByText(/"name": "Review"/);
    await expect(output).toBeVisible();
    await userEvent.click(history);
    await expect(output).not.toBeVisible();
    await userEvent.click(history);
    await expect(output).toBeVisible();
    await expect(tool).toHaveAttribute("aria-expanded", "true");
  },
};

export const TypingWithLongHistory: Story = {
  args: { session: { ...session, messages: Array.from({ length: 200 }, (_, index) => ({
    id: `message-${index}`, authorRole: index % 2 ? "agent" : "human", authorName: index % 2 ? "Assistant" : "Human",
    body: `## Message ${index}\n\n- Review **the configuration**.\n- Check the next step.`, createdAt: session.createdAt,
  })) } },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const message = args.session!.messages[0];
    const body = message.body;
    let reads = 0;
    Object.defineProperty(message, "body", { configurable: true, get() { reads++; return body; } });
    try {
      await userEvent.type(canvas.getByRole("textbox", { name: "Your chat message" }), "Check the next step");
      await expect(reads).toBe(0);
      await expect(canvas.getByRole("textbox", { name: "Your chat message" })).toHaveTextContent("Check the next step");
    } finally { Object.defineProperty(message, "body", { configurable: true, writable: true, value: body }); }
  },
};
