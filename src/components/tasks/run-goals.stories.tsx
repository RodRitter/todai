import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { Button } from "@/components/ui/button";
import { RunGoals } from "./run-goals";

const meta = {
  title: "Tasks/Run goals", component: RunGoals,
  args: { running: true, goals: [
    { id: "inspect", title: "Inspect the files", status: "complete" },
    { id: "repair", title: "Repair the import", status: "in_progress" },
    { id: "verify", title: "Verify the result", status: "pending" },
  ] },
  parameters: { layout: "padded" },
} satisfies Meta<typeof RunGoals>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Active: Story = {};
export const Blocked: Story = {
  args: { running: false, goals: [{ id: "inspect", title: "Inspect the files", status: "complete" }, { id: "access", title: "The test service is unavailable. Restore the connection before running the integration checks.", status: "blocked" }] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/Blocked: The test service/)).toBeVisible();
    const trigger = canvas.getByRole("button", { name: "Goals: 1 of 2 complete" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await expect(canvas.getByRole("list", { name: "Agent goals" })).toBeVisible();
  },
};
export const Dark: Story = { ...Blocked, globals: { theme: "dark" } };
export const LiveUpdate: Story = {
  render: args => <UpdatingGoals {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Goals: 1 of 3 complete" }));
    await userEvent.click(canvas.getByRole("button", { name: "Complete repair" }));
    await expect(canvas.getByRole("button", { name: "Goals: 2 of 3 complete" })).toHaveAttribute("aria-expanded", "true");
    await expect(canvas.getByText("Repair the import — Complete")).toBeVisible();
  },
};
function UpdatingGoals(args: React.ComponentProps<typeof RunGoals>) {
  const [goals, setGoals] = useState(args.goals);
  return <><RunGoals {...args} goals={goals} /><Button onClick={() => setGoals(goals.map(goal => goal.id === "repair" ? { ...goal, status: "complete" } : goal))}>Complete repair</Button></>;
}
