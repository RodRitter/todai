import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AppShell } from "./app-shell";
import { Button } from "./ui/button";

const meta = {
  title: "Layout/App shell",
  component: AppShell,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  args: {
    children: (
      <main id="task-board" className="p-8" tabIndex={-1}>
        Board content
      </main>
    ),
  },
} satisfies Meta<typeof AppShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SidebarDivider: Story = { args: { navigationCounts: {} } };
export const SidebarDividerDark: Story = { ...SidebarDivider, globals: { theme: "dark" } };
export const SidebarDividerMobile: Story = {
  ...SidebarDivider,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};
export const HeaderAction: Story = {
  args: { headerActions: <Button size="sm">New task</Button> },
};
export const CollapsibleSidebar: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Collapse sidebar" }),
    );
    await expect(
      canvas.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(
      canvas.getByRole("button", { name: "Expand sidebar" }),
    );
    await expect(
      canvas.getByRole("navigation", { name: "Main navigation" }),
    ).toBeVisible();
  },
};

export const Artifacts: Story = {
  args: { screen: "artifacts", children: <main className="p-8">Workspace artifacts</main> },
};

export const Memory: Story = {
  args: { screen: "memory", children: <main className="p-8">Accepted workspace memory</main> },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole("link", { name: "Memory" })).toHaveAttribute("aria-current", "page");
  },
};

export const Counts: Story = {
  args: { navigationCounts: { chat: 12, agents: 4, artifacts: 28, memory: 153 } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const [name, description] of [["Chat", "12 conversations"], ["Agents", "4 agents"], ["Artifacts", "28 artifacts"], ["Memory", "153 memories"]]) {
      await expect(canvas.getByRole("link", { name })).toHaveAccessibleDescription(description);
    }
  },
};
export const EmptyCounts: Story = {
  args: { navigationCounts: { chat: 0, agents: 0, artifacts: 0, memory: 0 } },
};
export const UnavailableCounts: Story = { args: { navigationCounts: {} } };
export const CountsDark: Story = { ...Counts, globals: { theme: "dark" } };
export const CountsMobile: Story = {
  ...Counts,
  globals: { viewport: { value: "mobile1", isRotated: false } },
};

export const DevJournal: Story = {
  args: { screen: "times", headerTitle: "Todai", navigationCounts: {}, children: <main className="p-4 md:p-8">Journal content</main> },
};
