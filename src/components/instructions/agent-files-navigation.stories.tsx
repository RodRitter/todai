import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { AgentFilesNavigation } from "./agent-files-navigation";

const meta = {
  title: "Workspace/Agent Files navigation",
  component: AgentFilesNavigation,
  args: { activeFile: "AGENTS.md", initialFiles: ["AGENTS.md", "DESIGN.md"] },
} satisfies Meta<typeof AgentFilesNavigation>;
export default meta;
type Story = StoryObj<typeof meta>;
export const ExistingFiles: Story = { play: async ({ canvasElement }) => {
  const canvas = within(canvasElement);
  await expect(canvas.getByRole("link", { name: "AGENTS.md" })).toHaveAttribute("aria-current", "page");
  await expect(canvas.queryByRole("link", { name: "CLAUDE.md" })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Agent Files" }));
  await expect(canvas.queryByRole("link", { name: "AGENTS.md" })).not.toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: "Agent Files" }));
  await expect(canvas.getByRole("link", { name: "AGENTS.md" })).toBeVisible();
} };
export const NoFiles: Story = { args: { initialFiles: [] }, play: async ({ canvasElement }) => {
  await expect(within(canvasElement).queryByRole("button", { name: "Agent Files" })).not.toBeInTheDocument();
} };
export const Dark: Story = { globals: { theme: "dark" } };
export const Mobile: Story = { globals: { viewport: { value: "mobile1", isRotated: false } } };
