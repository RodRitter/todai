import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { SkillTree } from "./skill-tree";

const meta = { title: "Skills/SkillTree", component: SkillTree } satisfies Meta<typeof SkillTree>;
export default meta;
type Story = StoryObj<typeof meta>;

function Library({ search = "" }: { search?: string }) {
  const [open, setOpen] = useState<string | null>(".agents");
  return <div className="w-80">{[".agents", ".codex"].map((directory) => <SkillTree
    key={directory} label={`Root (${directory})`} readOnly disabled={false} search={search}
    open={open === directory} onOpenChange={(value) => setOpen(value ? directory : null)} onSelect={() => {}}
    data={{ directory: `~/${directory}/skills`, skills: ["research", "repo-documentation"].map((id) => ({ id, path: `~/${directory}/skills/${id}/SKILL.md`, content: "# Skill", revision: "1" })) }}
  />)}</div>;
}

export const SingleOpen: Story = {
  args: { label: "Root", data: null, open: false, onOpenChange: () => {}, search: "", disabled: false, onSelect: () => {} },
  render: () => <Library />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const agents = canvas.getByRole("button", { name: /Root \(\.agents\)/ });
    const codex = canvas.getByRole("button", { name: /Root \(\.codex\)/ });
    await expect(agents).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(codex);
    await expect(agents).toHaveAttribute("aria-expanded", "false");
    await expect(codex).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(canvas.getByRole("button", { name: "research" }));
    await userEvent.click(canvas.getByRole("button", { name: "repo-documentation" }));
    await expect(canvas.getByRole("button", { name: "research" })).toHaveAttribute("aria-expanded", "false");
  },
};
export const SearchCounts: Story = {
  ...SingleOpen,
  render: () => <Library search="repo" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByText("1/2")).toHaveLength(2);
    await expect(canvas.queryByRole("button", { name: "research" })).not.toBeInTheDocument();
  },
};
export const Dark: Story = { ...SearchCounts, globals: { theme: "dark" } };
