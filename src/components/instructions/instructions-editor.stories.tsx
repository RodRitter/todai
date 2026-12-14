import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { InstructionsEditor } from "./instructions-editor";

const file = { path: "/workspace/AGENTS.md", exists: true, content: "# Instructions\n\nRun tests before committing.\n", revision: "saved" };
function EditorExample(args: ComponentProps<typeof InstructionsEditor>) {
  const [draft, setDraft] = useState(args.draft);
  return <InstructionsEditor {...args} draft={draft} onChange={(value) => { setDraft(value); args.onChange(value); }} />;
}

const meta = {
  title: "Workspace/AGENTS.md",
  component: InstructionsEditor,
  render: (args) => <EditorExample {...args} />,
  args: { file, draft: file.content, loading: false, busy: false, onChange: fn(), onSave: fn(), onReload: fn() },
  decorators: [(Story) => <main className="mx-auto h-[calc(100dvh-3.5rem)] max-w-5xl p-4 md:p-8"><Story /></main>],
} satisfies Meta<typeof InstructionsEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Editor: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "Save" })).toBeDisabled();
    await expect(canvas.getByRole("heading", { name: "Instructions" })).toBeVisible();
    await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
    const editor = canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" });
    await expect(editor).toHaveValue(file.content);
    await expect(canvas.queryByRole("button", { name: "Bold" })).not.toBeInTheDocument();
    await userEvent.clear(editor);
    await userEvent.type(editor, "# Updated instructions");
    await expect(args.onChange).toHaveBeenLastCalledWith("# Updated instructions");
    await userEvent.click(canvas.getByRole("tab", { name: "Preview" }));
    await expect(canvas.getByRole("heading", { name: "Updated instructions" })).toBeVisible();
    await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
    await expect(canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" })).toHaveValue("# Updated instructions");
  },
};
export const Edited: Story = { args: { draft: "# Updated instructions" }, play: async ({ canvasElement, args }) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Save" }));
  await expect(args.onSave).toHaveBeenCalled();
} };
export const BlankFile: Story = { args: { file: { ...file, content: "" }, draft: "" } };
export const Loading: Story = { args: { loading: true, file: null } };
export const LoadFailure: Story = { args: { file: null }, play: async ({ canvasElement, args }) => {
  await userEvent.click(within(canvasElement).getByRole("button", { name: "Retry loading AGENTS.md" }));
  await expect(args.onReload).toHaveBeenCalled();
} };
export const Saving: Story = { args: { busy: true, draft: "Updated" }, play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
  await expect(canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" })).toBeDisabled();
} };
export const Dark: Story = { globals: { theme: "dark" } };
export const Mobile: Story = { globals: { viewport: { value: "mobile1", isRotated: false } } };
export const LongContent: Story = { args: { draft: "# Rules\n\n" + "Keep the workspace instructions current.\n".repeat(100) } };

const commentedSource = "<!-- nx configuration start-->\n<!-- Leave the start & end comments to automatically receive updates. -->\n\n# Instructions\n\nUse tests.\n\n<!-- nx configuration end-->";
export const SourceComments: Story = {
  args: { file: { ...file, content: commentedSource }, draft: commentedSource },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("heading", { name: "Instructions" })).toBeVisible();
    await expect(canvas.queryByText("<!-- nx configuration start-->")).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
    await expect(canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" })).toHaveValue(commentedSource);
    await userEvent.click(canvas.getByRole("tab", { name: "Preview" }));
    await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
    await expect(canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" })).toHaveValue(commentedSource);
    await expect(canvas.getByRole("button", { name: "Save" })).toBeDisabled();
  },
};

export const ViewportFooter: Story = {
  args: { draft: "# Long file\n\n" + "Workspace instructions.\n\n".repeat(150) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const footer = canvas.getByRole("button", { name: "Save" }).closest('[data-slot="card-footer"]')!;
    const viewportHeight = canvasElement.ownerDocument.defaultView!.innerHeight;
    await expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(viewportHeight);
    const preview = canvasElement.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')!;
    await expect(preview.scrollHeight).toBeGreaterThan(preview.clientHeight);
    await userEvent.click(canvas.getByRole("tab", { name: "Edit source" }));
    const source = canvas.getByRole("textbox", { name: "AGENTS.md Markdown source" });
    await expect(source.scrollHeight).toBeGreaterThan(source.clientHeight);
    await expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(viewportHeight);
  },
};
export const MobileViewportFooter: Story = {
  ...ViewportFooter,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
