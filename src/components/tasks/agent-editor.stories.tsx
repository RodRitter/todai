import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { AgentEditor } from "./agent-editor";

const meta = {
  title: "Agents/Agent editor",
  component: AgentEditor,
  tags: ["autodocs"],
  args: { onClose: fn(), onSave: fn(async () => {}) },
} satisfies Meta<typeof AgentEditor>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Unconfigured: Story = {};
export const Configured: Story = {
  args: {
    agent: {
      id: "reviewer",
      name: "Reviewer",
      tool: "codex",
      model: "review-model",
      effort: "high",
      instructions:
        "Review the changes and leave a handover with your findings.",
      permissions: "read-only",
    },
  },
};

export const ToolModels: Story = {
  args: { agent: Configured.args!.agent },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    const dialog = within(await body.findByRole("dialog"));
    const settings = within(
      dialog.getByRole("group", { name: "Execution settings" }),
    );
    await expect(settings.getByLabelText("Execution tool")).toHaveValue(
      "codex",
    );
    await expect(settings.getByLabelText("Model")).toHaveValue("review-model");
    await expect(settings.getByLabelText("Effort")).toHaveValue("high");
    await expect(
      canvasElement.ownerDocument.getElementById("agent-model-options"),
    ).toContainHTML('value="gpt-6.1-sol"');
    await userEvent.clear(dialog.getByLabelText("Model"));
    await userEvent.type(dialog.getByLabelText("Model"), "custom-codex-model");
    await userEvent.selectOptions(
      dialog.getByLabelText("Execution tool"),
      "codex",
    );
    await expect(dialog.getByLabelText("Model")).toHaveValue(
      "custom-codex-model",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await expect(args.onSave).toHaveBeenCalledWith(
      expect.objectContaining({ tool: "codex", model: "custom-codex-model" }),
    );
  },
};

export const ApprovalBeforeEdits: Story = {
  args: { agent: { ...Configured.args!.agent!, requireApprovalBeforeEdits: true } },
  play: async ({ canvasElement, args }) => {
    const dialog = within(await within(canvasElement.ownerDocument.body).findByRole("dialog"));
    const approval = dialog.getByRole("switch", { name: "Require approval before edits" });
    await expect(approval).toBeChecked();
    await userEvent.click(approval);
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await expect(args.onSave).toHaveBeenCalledWith(expect.objectContaining({ requireApprovalBeforeEdits: false }));
  },
};

export const SkillInstructions: Story = {
  args: { agent: { ...Configured.args!.agent!, instructions: "" } },
  beforeEach: () => {
    const original = globalThis.fetch;
    globalThis.fetch = async (input, options) => String(input).startsWith("/api/references")
      ? Response.json({ references: [{ kind: "skill", label: "$planning", path: "/workspace/.agents/skills/planning/SKILL.md", detail: "Plan work" }] })
      : original(input, options);
    return () => { globalThis.fetch = original; };
  },
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    const dialog = within(await page.findByRole("dialog"));
    await userEvent.click(await dialog.findByRole("textbox", { name: "Instructions" }));
    await userEvent.keyboard("$planning");
    await page.findByRole("option", { name: /planning/ });
    await userEvent.click(page.getByRole("textbox", { name: "Search tags" }));
    await expect(args.onSave).not.toHaveBeenCalled();
    await userEvent.click(page.getByRole("option", { name: /planning/ }));
    await expect(args.onSave).not.toHaveBeenCalled();
    await expect(dialog.getByRole("link", { name: "$planning" })).toHaveAttribute("href", "/workspace/.agents/skills/planning/SKILL.md");
    await userEvent.click(dialog.getByRole("textbox", { name: "Agent name" }));
    await expect(args.onSave).toHaveBeenCalledWith(expect.objectContaining({ instructions: expect.stringContaining("[$planning](/workspace/.agents/skills/planning/SKILL.md)") }));
  },
};
export const SkillInstructionsDark: Story = { ...SkillInstructions, globals: { theme: "dark" } };
export const SkillInstructionsNarrow: Story = { ...SkillInstructions, globals: { viewport: { value: "mobile1" } } };

export const FixedFooter: Story = {
  args: Configured.args,
  play: async ({ canvasElement }) => {
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    const viewport = dialog.querySelector<HTMLElement>("[data-slot=scroll-area-viewport]")!;
    const footer = within(dialog).getByRole("button", { name: "Save agent" });
    const top = footer.getBoundingClientRect().top;
    viewport.scrollTop = viewport.scrollHeight;
    await expect(footer).toBeVisible();
    await expect(footer.getBoundingClientRect().top).toBe(top);
    await expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight);
  },
};

export const FixedFooterDark: Story = { ...FixedFooter, globals: { theme: "dark" } };
