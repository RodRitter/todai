import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, within } from "storybook/test";
import { TaskMergeDialog } from "./task-merge-dialog";

const meta = {
  title: "Tasks/Merge task branch", component: TaskMergeDialog,
  args: { source: "todai/task-3", disabled: false, onClose: fn(), actions: {
    options: fn().mockResolvedValue({ sourceBranch: "todai/task-3", currentBranch: "main", branches: ["main", "release"] }),
    merge: fn().mockResolvedValue(undefined),
  } },
} satisfies Meta<typeof TaskMergeDialog>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement.ownerDocument.body);
    await expect(await page.findByRole("option", { name: "main" })).toBeInTheDocument();
    await expect(page.getByLabelText("Target branch")).toHaveValue("main");
    await userEvent.selectOptions(page.getByLabelText("Target branch"), "release");
    await userEvent.click(page.getByRole("button", { name: "Merge and clean up" }));
    await expect(args.actions.merge).toHaveBeenCalledWith("release");
  },
};
export const Dark: Story = { globals: { theme: "dark" } };
export const Narrow: Story = { globals: { viewport: { value: "mobile1" } } };
export const Loading: Story = { args: { actions: { options: () => new Promise(() => {}), merge: fn() } } };
export const LoadFailure: Story = { args: { actions: { options: fn().mockRejectedValue(new Error("Could not load branches.")), merge: fn() } } };
export const MergeFailure: Story = { args: { actions: { ...meta.args.actions, merge: fn().mockRejectedValue(new Error("Merge failed. The task branch and worktree remain.")) } } };
export const Busy: Story = { args: { disabled: true } };
export const DetachedHead: Story = { args: { actions: { ...meta.args.actions, options: fn().mockResolvedValue({ sourceBranch: "todai/task-3", currentBranch: null, branches: ["main", "release"] }) } } };
