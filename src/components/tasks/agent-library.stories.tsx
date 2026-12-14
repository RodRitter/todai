import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fireEvent, userEvent, waitFor, within } from "storybook/test";
import { AgentLibrary } from "./agent-library";

const reviewer = {
  id: "reviewer",
  name: "Reviewer",
  tool: "codex",
  model: "custom-model",
  effort: "high",
  instructions: "",
  permissions: "read-only",
} as const;
const meta = {
  title: "Agents/Agent library",
  component: AgentLibrary,
  parameters: { layout: "fullscreen" },
  tags: ["autodocs"],
} satisfies Meta<typeof AgentLibrary>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Assigned: Story = {
  args: {
    initialAgents: [reviewer],
    initialAssignments: [
      { column: "In review", agentId: "reviewer" },
      { column: "Done", agentId: "reviewer" },
    ],
  },
};
export const CreateEditDelete: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "New agent" }));
    let dialog = within(await body.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("Agent name"), "My reviewer");
    await expect(
      dialog.getByRole("combobox", { name: "Execution tool" }),
    ).toHaveValue("codex");
    await expect(
      dialog.getByRole("combobox", { name: "Model" }),
    ).toHaveAttribute("list", "agent-model-options");
    await userEvent.type(dialog.getByLabelText("Model"), "my-custom-model");
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await expect(
      canvas.getByRole("region", { name: "My reviewer" }),
    ).toBeVisible();
    await userEvent.click(
      canvas.getByRole("button", { name: "Edit My reviewer" }),
    );
    dialog = within(await body.findByRole("dialog"));
    await expect(dialog.getByLabelText("Model")).toHaveValue("my-custom-model");
    await userEvent.clear(dialog.getByLabelText("Agent name"));
    await userEvent.type(
      dialog.getByLabelText("Agent name"),
      "Updated reviewer",
    );
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await waitFor(() =>
      expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    await expect(
      canvas.getByRole("region", { name: "Updated reviewer" }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Delete agent" }));
    await userEvent.click(within(await body.findByRole("dialog", { name: /^(Delete|Clear|Archive)/ })).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(
        canvas.getByText("No agents yet. Create an agent to get started."),
      ).toBeVisible(),
    );
  },
};
export const InvalidModel: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "New agent" }));
    const dialog = within(await body.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("Agent name"), "Reviewer");
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await expect(dialog.getByLabelText("Model")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(
      dialog.getByText("Enter a model supported by your Codex CLI account."),
    ).toBeVisible();
  },
};
export const FailedSave: Story = {
  args: {
    persistence: {
      save: async () => {
        throw new Error("Storage unavailable");
      },
      delete: async () => {},
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "New agent" }));
    const dialog = within(await body.findByRole("dialog"));
    await userEvent.type(dialog.getByLabelText("Agent name"), "Unsaved agent");
    await userEvent.type(dialog.getByLabelText("Model"), "custom-model");
    await userEvent.click(dialog.getByRole("button", { name: "Save agent" }));
    await body.findByText(
      "Could not save agent. Check local database access and try again. Your draft is still open.",
    );
    await expect(dialog.getByLabelText("Agent name")).toHaveValue(
      "Unsaved agent",
    );
    await expect(
      dialog.getByRole("button", { name: "Save agent" }),
    ).toBeEnabled();
  },
};

export const CompactList: Story = {
  args: {
    initialAgents: [
      {
        ...reviewer,
        id: "planner",
        name: "Planner",
        model: "gpt-6.1-sol",
        effort: "medium",
      },
      reviewer,
      {
        ...reviewer,
        id: "builder",
        name: "Builder",
        model: "gpt-6.1-terra",
        permissions: "workspace-write",
      },
    ],
    initialAssignments: [
      { column: "To do", agentId: "planner" },
      { column: "In review", agentId: "reviewer" },
      { column: "In progress", agentId: "builder" },
    ],
  },
};

export const KeyboardRowEditing: Story = {
  args: { initialAgents: [reviewer] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    const row = canvas.getByRole("button", { name: "Edit Reviewer" });
    for (const key of ["{Enter}", " "]) {
      row.focus();
      await userEvent.keyboard(key);
      const dialog = within(await body.findByRole("dialog"));
      await expect(dialog.getByLabelText("Agent name")).toHaveValue("Reviewer");
      await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(body.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    }
    await userEvent.click(canvas.getByRole("button", { name: "Delete agent" }));
    await userEvent.click(within(await body.findByRole("dialog", { name: /^(Delete|Clear|Archive)/ })).getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(
        canvas.queryByRole("button", { name: "Edit Reviewer" }),
      ).not.toBeInTheDocument(),
    );
    await expect(body.queryByRole("dialog")).not.toBeInTheDocument();
  },
};

export const DefaultExecutorAndToolSettings: Story = {
  args: { defaultExecutor: "claude", initialAgents: [reviewer] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "New agent" }));
    let dialog = within(await body.findByRole("dialog"));
    await expect(dialog.getByLabelText("Execution tool")).toHaveValue("claude");
    await expect(dialog.getByLabelText("Permissions")).toHaveValue("dontAsk");
    await userEvent.type(dialog.getByLabelText("Model"), "sonnet");
    await userEvent.selectOptions(dialog.getByLabelText("Effort"), "max");
    await userEvent.selectOptions(dialog.getByLabelText("Permissions"), "acceptEdits");
    await userEvent.selectOptions(dialog.getByLabelText("Execution tool"), "codex");
    await expect(dialog.getByLabelText("Model")).toHaveValue("");
    await expect(dialog.getByLabelText("Effort")).toHaveValue("medium");
    await expect(dialog.getByLabelText("Permissions")).toHaveValue("workspace-write");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await userEvent.click(canvas.getByRole("button", { name: "Edit Reviewer" }));
    dialog = within(await body.findByRole("dialog"));
    await expect(dialog.getByLabelText("Execution tool")).toHaveValue("codex");
    await expect(dialog.getByLabelText("Permissions")).toHaveValue("read-only");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  },
};

export const ReorderAgents: Story = {
  args: CompactList.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("button", { name: /Move .* (up|down)/ })).not.toBeInTheDocument();
    const row = canvas.getByRole("button", { name: "Edit Reviewer" });
    row.focus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await waitFor(() => expect(canvas.getAllByRole("region").map((row) => row.getAttribute("aria-label"))).toEqual(["Reviewer", "Planner", "Builder"]));
    row.focus();
    await userEvent.keyboard("{Alt>}{ArrowDown}{/Alt}");
    await waitFor(() => expect(canvas.getAllByRole("region").map((row) => row.getAttribute("aria-label"))).toEqual(["Planner", "Reviewer", "Builder"]));
  },
};

export const FailedReorder: Story = {
  args: {
    ...CompactList.args,
    persistence: {
      save: async (agent) => agent,
      delete: async () => {},
      reorder: async () => { throw new Error("Storage unavailable"); },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    canvas.getByRole("button", { name: "Edit Reviewer" }).focus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");
    await within(canvasElement.ownerDocument.body).findByText("Could not reorder agents. Try again.");
    await expect(canvas.getAllByRole("region").map((row) => row.getAttribute("aria-label"))).toEqual(["Planner", "Reviewer", "Builder"]);
    await expect(canvas.getByRole("button", { name: "Edit Reviewer" })).toBeEnabled();
  },
};

export const DragAgentOrder: Story = {
  args: CompactList.args,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const list = canvas.getByRole("list", { name: "Agent order" });
    const rows = within(list).getAllByRole("listitem");
    const transfer = new DataTransfer();
    fireEvent.dragStart(canvas.getByRole("button", { name: "Edit Planner" }), { dataTransfer: transfer });
    const bounds = rows[2].getBoundingClientRect();
    fireEvent.dragOver(rows[2], { dataTransfer: transfer, clientY: bounds.bottom - 1 });
    fireEvent.drop(rows[2], { dataTransfer: transfer, clientY: bounds.bottom - 1 });
    fireEvent.dragEnd(rows[0], { dataTransfer: transfer });
    fireEvent.click(canvas.getByRole("button", { name: "Edit Planner" }), { detail: 1 });
    await expect(within(canvasElement.ownerDocument.body).queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(canvas.getAllByRole("region").map((row) => row.getAttribute("aria-label"))).toEqual(["Reviewer", "Builder", "Planner"]));
  },
};

export const BoardCount: Story = {
  args: {
    initialAgents: [reviewer],
    initialAssignments: [
      { column: "To do", agentId: reviewer.id, boardId: "one", boardName: "Board" },
      { column: "In review", agentId: reviewer.id, boardId: "one", boardName: "Board" },
      { column: "Done", agentId: reviewer.id, boardId: "two", boardName: "Board" },
    ],
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText("2 Boards")).toBeVisible();
  },
};

export const ClickRowToEdit: Story = {
  args: { initialAgents: [reviewer] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("button", { name: "Edit Reviewer" }));
    const dialog = within(await body.findByRole("dialog"));
    await expect(dialog.getByLabelText("Agent name")).toHaveValue("Reviewer");
    await userEvent.click(dialog.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(body.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(canvas.getByRole("button", { name: "Delete agent" }));
    await expect(await body.findByRole("dialog", { name: "Delete agent?" })).toBeVisible();
    await expect(body.queryByRole("dialog", { name: "Edit agent" })).not.toBeInTheDocument();
  },
};
