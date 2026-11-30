import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within, waitFor } from "storybook/test";
import { ConversationMessage } from "@/components/conversation/conversation-message";

function previewPng(portrait: boolean) {
  const canvas = document.createElement("canvas");
  canvas.width = portrait ? 240 : 640;
  canvas.height = portrait ? 480 : 360;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#dbeafe";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#2563eb";
  context.fillRect(24, 24, canvas.width - 48, 48);
  context.fillStyle = "#ffffff";
  context.fillRect(24, 96, canvas.width - 48, canvas.height - 120);
  return Uint8Array.from(atob(canvas.toDataURL("image/png").split(",")[1]), char => char.charCodeAt(0));
}
const meta = {
  title: "Conversation/Image artifacts",
  component: ConversationMessage,
  args: { variant: "comment", message: { id: "images", taskId: "task", authorName: "Designer", createdAt: "2026-11-30T10:00:00Z", body: "Compare the [Settings mockup](#artifact/first) with the second option.", artifacts: [{ artifactId: "first" }, { artifactId: "second" }, { artifactId: "first" }, { artifactId: "document" }] } },
  beforeEach: (context) => {
    const original = globalThis.fetch;
    let failed = false;
    globalThis.fetch = async (input, options) => {
      const path = String(input);
      if (!path.startsWith("/api/artifacts")) return original(input, options);
      if (context.parameters.loading) return new Promise((_, reject) => options?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError"))));
      const id = new URL(path, "http://localhost").searchParams.get("id");
      if (path.startsWith("/api/artifacts/download")) {
        if (context.parameters.failure && id === "first" && !failed) { failed = true; return new Response("Unavailable", { status: 500 }); }
        return new Response(previewPng(id === "second"), { headers: { "Content-Type": "image/png" } });
      }
      return Response.json({ id, workspaceId: "workspace", archived: false, title: id === "first" ? "Settings mockup" : "Second option with a long descriptive title for a narrow layout", description: "", type: id === "document" ? "text" : "file", creator: "Designer", createdAt: "2026-11-30", updatedAt: "2026-11-30", filename: "mockup.png", mediaType: "image/png", byteSize: 68, url: null });
    };
    return () => { globalThis.fetch = original; };
  },
} satisfies Meta<typeof ConversationMessage>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Grid: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const grid = canvas.getByLabelText("Comment images");
    await waitFor(() => expect(within(grid).getAllByRole("img")).toHaveLength(2));
    const preview = within(grid).getByRole("button", { name: "Open Settings mockup" });
    preview.focus();
    await expect(preview).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    let dialog = await within(document.body).findByRole("dialog");
    await expect(within(dialog).getByRole("heading", { name: "Settings mockup" })).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "Settings mockup" }));
    dialog = await within(document.body).findByRole("dialog");
    await expect(within(dialog).getByRole("heading", { name: "Settings mockup" })).toBeVisible();
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
  },
};
export const Narrow: Story = { decorators: [(Story) => <div className="max-w-80"><Story /></div>] };
export const Dark: Story = { globals: { theme: "dark" } };
export const Loading: Story = { parameters: { loading: true } };
export const Retry: Story = { parameters: { failure: true }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("button", { name: "Retry image" }));
  await waitFor(() => expect(canvas.getAllByRole("img")).toHaveLength(2));
} };

// Both task and workspace chats use this message shape without saved comment associations.
export const TaskChat: Story = { ...Grid, args: { variant: "chat", message: { ...meta.args.message, artifacts: undefined, body: "Compare [Settings mockup](#artifact/first) and [option two](#artifact/second). See [the notes](#artifact/document)." } } };
export const WorkspaceChat: Story = { ...TaskChat, args: { ...TaskChat.args, message: { ...TaskChat.args!.message!, taskId: undefined, authorRole: "agent" } } };

export const SingleImage: Story = {
  args: { message: { ...meta.args.message, body: "The [Settings mockup](#artifact/first) is ready.", artifacts: [{ artifactId: "first" }] } },
  play: async ({ canvasElement }) => {
    const grid = within(canvasElement).getByLabelText("Comment images");
    const image = await within(grid).findByRole("img") as HTMLImageElement;
    await waitFor(() => expect(image.naturalWidth).toBeGreaterThan(0));
    const tile = within(grid).getByRole("button", { name: "Open Settings mockup" });
    await expect(tile.getBoundingClientRect().width).toBeLessThanOrEqual(194);
    await expect(Math.abs(tile.getBoundingClientRect().width - image.getBoundingClientRect().width)).toBeLessThanOrEqual(2);
  },
};
