import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { GenerationControls } from "./generation-controls";
const meta = { title: "Dev Journal/Generation controls", component: GenerationControls,
  args: { input: { startDate: "2026-12-01", endDate: "2026-12-07", timezone: "Africa/Johannesburg", branch: "prod_mob", tool: "codex", model: "gpt-6.1-sol", effort: "medium" }, onChange: () => {}, onGenerate: () => {} },
  render: function Controls(args) { const [input, setInput] = useState(args.input); return <GenerationControls {...args} input={input} onChange={setInput} />; },
} satisfies Meta<typeof GenerationControls>;
export default meta;
type Story = StoryObj<typeof meta>;
export const HeaderButton: Story = {
  play: async ({ canvasElement }) => {
    const body = within(canvasElement.ownerDocument.body);
    const trigger = within(canvasElement).getByRole("button", { name: "Generation settings" });
    await expect(body.queryByRole("dialog")).not.toBeInTheDocument();
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    const dialog = await body.findByRole("dialog", { name: "Generation settings" });
    await expect(within(dialog).getByLabelText("Start date")).toBeVisible();
    await userEvent.clear(within(dialog).getByLabelText("Branch on origin"));
    await userEvent.type(within(dialog).getByLabelText("Branch on origin"), "main");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    await expect(within(await body.findByRole("dialog")).getByLabelText("Branch on origin")).toHaveValue("main");
    await userEvent.click(within(await body.findByRole("dialog")).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
export const DialogOpen: Story = { args: { defaultOpen: true } };
export const Generating: Story = { args: { defaultOpen: true, busy: true } };
export const Dark: Story = { args: { defaultOpen: true }, globals: { theme: "dark" } };

export const GeneratingButton: Story = {
  args: { busy: true },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: "Generation settings: generating edition" });
    const icon = button.querySelector("svg")!;
    const view = canvasElement.ownerDocument.defaultView!;
    const reducedMotion = view.matchMedia("(prefers-reduced-motion: reduce)").matches;
    await expect(view.getComputedStyle(icon).animationName).toBe(reducedMotion ? "none" : "spin");
    await userEvent.click(button);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(within(dialog).getByRole("button", { name: "Generating…" })).toBeDisabled();
  },
};
