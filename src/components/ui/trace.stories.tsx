import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceLine, TraceSteps, TraceTitle } from "./trace";

const meta = { title: "Layout/Trace", component: Trace, parameters: { layout: "padded" } } satisfies Meta<typeof Trace>;
export default meta;
type Story = StoryObj<typeof meta>;

export const LongRun: Story = {
  render: () => <Trace><TraceCollapsible>
    <TraceCollapsibleTrigger><TraceTitle>Completed run: 2000 steps</TraceTitle></TraceCollapsibleTrigger>
    <TraceCollapsibleContent keepMounted><TraceSteps items={Array.from({ length: 2000 }, (_, id) => id)} running={false}>
      {id => <TraceLine role="listitem" key={id}><TraceTitle>Step {id + 1}: Completed command</TraceTitle></TraceLine>}
    </TraceSteps></TraceCollapsibleContent>
  </TraceCollapsible></Trace>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "Completed run: 2000 steps" });
    await expect(canvas.queryByRole("list")).toBeNull();
    await userEvent.click(trigger);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(101);
    const viewport = canvas.getByLabelText("Trace details");
    await waitFor(() => expect(viewport.scrollHeight).toBeGreaterThan(viewport.clientHeight));
    await expect(viewport.clientHeight).toBeLessThanOrEqual(384);
    viewport.focus();
    await expect(viewport).toHaveFocus();
    viewport.scrollTop = viewport.scrollHeight;
    await expect(viewport.scrollTop).toBeGreaterThan(0);
    viewport.scrollTop = 0;
    await userEvent.click(canvas.getByRole("button", { name: "Show 100 earlier steps (1900 hidden)" }));
    await expect(canvas.getAllByRole("listitem")).toHaveLength(201);
    await userEvent.click(trigger);
    await userEvent.click(trigger);
    await expect(canvas.getAllByRole("listitem")).toHaveLength(201);
  },
};
export const LongRunDark: Story = { ...LongRun, globals: { theme: "dark" } };
export const LiveRun: Story = {
  render: () => <TraceCollapsible defaultOpen><TraceCollapsibleTrigger><TraceLine status="running"><TraceTitle>Agent is working</TraceTitle></TraceLine></TraceCollapsibleTrigger>
    <TraceCollapsibleContent><TraceSteps items={Array.from({ length: 2000 }, (_, id) => id)} running>
      {id => <TraceLine role="listitem" key={id} status={id === 1999 ? "error" : "complete"}><TraceTitle>Step {id + 1}</TraceTitle></TraceLine>}
    </TraceSteps></TraceCollapsibleContent></TraceCollapsible>,
};
