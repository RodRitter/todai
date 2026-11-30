import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within, waitFor, fn } from "storybook/test";
import { TaskEditor } from "@/components/tasks/task-editor";
import { TaskComments } from "@/components/tasks/task-comments";
import type { TaskComment } from "@/domain/task";
import type { Artifact } from "@/domain/artifact";
import { ArtifactUpload } from "./artifact-upload";
import { AttachmentRow } from "./attachment-row";
import { AttachmentPicker } from "./artifact-upload";
import { Button } from "@/components/ui/button";

const saveTask = fn();

const meta = {
  title: "Artifacts/File uploads",
  component: ArtifactUpload,
  args: { onSelect: () => {} },
  parameters: { layout: "centered" },
  beforeEach: (context) => {
    saveTask.mockClear();
    const original = globalThis.fetch;
    let attempts = 0;
    const files = new Map<string, Artifact>();
    globalThis.fetch = async (input, options) => {
      const url = String(input);
      if (!url.startsWith("/api/artifacts") && !url.startsWith("/api/attachments")) return original(input, options);
      if (url.includes("/content")) return Response.json({ status: context.parameters.unsupported ? "unsupported" : "ready", text: "Evidence", truncated: false, message: "Content reading is not supported." });
      if (options?.method !== "POST") { const id = new URL(url, "http://localhost").searchParams.get("id"); return Response.json(id ? files.get(id) : [...files.values()]); }
      if (context.parameters.pending) await new Promise((resolve) => setTimeout(resolve, 1500));
      if (context.parameters.failed && attempts++ === 0) return Response.json({ error: "Upload failed. Retry this file." }, { status: 500 });
      const form = options.body as FormData;
      const file = form.get("file") as File;
      const artifact = { id: crypto.randomUUID(), title: file.name, filename: file.name, type: "file", mediaType: file.type, byteSize: file.size } as Artifact;
      files.set(artifact.id, artifact);
      return Response.json(artifact);
    };
    return () => { globalThis.fetch = original; };
  },
  render: (args) => <div className="w-80 max-w-full"><ArtifactUpload {...args} /></div>,
} satisfies Meta<typeof ArtifactUpload>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ChooseFiles: Story = {};
export const MultipleFiles: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.upload(canvas.getByLabelText("Choose attachment files"), [new File(["Evidence"], "requirements.txt", { type: "text/plain" }), new File(["Notes"], "notes.md", { type: "text/markdown" })]);
    await expect(await canvas.findByText("requirements.txt")).toBeVisible();
    await expect(await canvas.findByText("notes.md")).toBeVisible();
    await expect(await canvas.findAllByText("Text ready")).toHaveLength(2);
  },
};
export const RetryFailure: Story = {
  parameters: { failed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.upload(canvas.getByLabelText("Choose attachment files"), new File(["Evidence"], "evidence.txt", { type: "text/plain" }));
    await userEvent.click(await canvas.findByRole("button", { name: "Retry evidence.txt" }));
    await expect(await canvas.findByText("Text ready")).toBeVisible();
  },
};
export const Unsupported: Story = { parameters: { unsupported: true }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.upload(canvas.getByLabelText("Choose attachment files"), new File(["Archive"], "archive.zip"));
  await expect(await canvas.findByText("Download only")).toBeVisible();
} };
export const Pending: Story = { parameters: { pending: true }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.upload(canvas.getByLabelText("Choose attachment files"), new File(["Evidence"], "evidence.txt"));
  await expect(canvas.getByRole("button", { name: "Uploading files…" })).toBeDisabled();
} };
export const Disabled: Story = { args: { disabled: true } };
export const Dark: Story = { ...MultipleFiles, globals: { theme: "dark" } };
export const AttachmentStates: Story = { render: () => <div className="w-80 max-w-full space-y-2">
  <AttachmentRow name="product-requirements-and-acceptance-criteria.docx" detail="Text ready" />
  <AttachmentRow name="screen.png" image detail="Image ready" />
  <AttachmentRow name="evidence.pdf" state="pending" detail="Reading…" />
  <AttachmentRow name="scanned-document.pdf" state="unsupported" detail="Download only" note="No text was found. Scanned pages are not read automatically." />
  <AttachmentRow name="damaged.docx" state="failed" detail="Reading failed" note="Could not read this document." actions={<Button type="button" size="xs" variant="ghost">Retry</Button>} />
</div> };
export const AttachmentStatesDark: Story = { ...AttachmentStates, globals: { theme: "dark" } };
export const Picker: Story = { render: function PickerExample() {
  const [files, setFiles] = useState<Artifact[]>([]);
  return <div className="w-80 max-w-full space-y-2"><AttachmentPicker onSelect={(file) => setFiles((items) => [...items, file])} />{files.map((file) => <AttachmentRow key={file.id} name={file.title} detail="Attached" />)}</div>;
} };

function CommentExample({ failFirst = false }: { failFirst?: boolean }) {
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [failed, setFailed] = useState(false);
  return <div className="w-96 max-w-full"><TaskComments comments={comments} onPostComment={async (body, attachments) => {
    if (failFirst && !failed) { setFailed(true); throw new Error("Could not send message."); }
    setComments((items) => [...items, { id: crypto.randomUUID(), taskId: "task", body, attachments, authorName: "Human", authorRole: "human", createdAt: new Date().toISOString() }]);
  }} /></div>;
}

export const AttachmentOnlyComment: Story = {
  render: () => <CommentExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement), page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("textbox", { name: "Your message" }));
    await userEvent.click(canvas.getByRole("button", { name: "Attach files" }));
    await userEvent.upload(page.getByLabelText("Choose attachment files"), new File(["Evidence"], "evidence.txt", { type: "text/plain" }));
    await page.findByText("Text ready");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(canvas.getByRole("button", { name: "Send message" })).toBeEnabled());
    await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
    await expect(await canvas.findByRole("button", { name: "Open evidence.txt" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Remove evidence.txt" })).not.toBeInTheDocument();
  },
};
export const RetainFailedComment: Story = {
  render: () => <CommentExample failFirst />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement), page = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("textbox", { name: "Your message" }));
    await userEvent.click(canvas.getByRole("button", { name: "Attach files" }));
    await userEvent.upload(page.getByLabelText("Choose attachment files"), new File(["Evidence"], "retained.txt", { type: "text/plain" }));
    await page.findByText("Text ready");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
    await expect(await canvas.findByRole("alert")).toHaveTextContent("Could not send message.");
    await expect(canvas.getByRole("button", { name: "Remove retained.txt" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Send message" }));
    await expect(await canvas.findByRole("button", { name: "Open retained.txt" })).toBeVisible();
  },
};

export const WholeDescription: Story = {
  render: () => <TaskEditor open onOpenChange={() => {}} onSave={saveTask} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.type(page.getByRole("textbox", { name: "Title" }), "Review requirements");
    const editor = page.getByRole("textbox", { name: "Description" });
    await userEvent.click(editor);
    await userEvent.keyboard("Read the attached document.");
    await userEvent.click(page.getByRole("button", { name: "Attach files" }));
    await userEvent.upload(page.getByLabelText("Choose attachment files"), new File(["Requirements"], "requirements.txt", { type: "text/plain" }));
    await page.findByText("Text ready");
    await userEvent.keyboard("{Escape}");
    await expect(editor).toHaveTextContent("Read the attached document.");
    await expect(editor).not.toHaveTextContent("requirements.txt");
    await expect(page.getByRole("button", { name: "Open requirements.txt" })).toBeVisible();
    await userEvent.click(page.getByRole("button", { name: "Create task" }));
    await waitFor(() => expect(saveTask).toHaveBeenCalled());
    const saved = saveTask.mock.calls[0][0];
    await expect(saved.description).toBe("Read the attached document.");
    await expect(saved.attachments).toHaveLength(1);
  },
};
