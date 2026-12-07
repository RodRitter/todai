import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Newspaper } from "./newspaper";
import { GenerationControls } from "./generation-controls";
const meta = { title: "Dev Journal/Newspaper", component: Newspaper, args: { workspaceName: "Todai" } } satisfies Meta<typeof Newspaper>;
export default meta;
type Story = StoryObj<typeof meta>;
const edition = { branch: "main", startDate: "2026-12-01", endDate: "2026-12-07", timezone: "Africa/Johannesburg", tool: "codex" as const, model: "example", effort: "medium" as const, generatedAt: "2026-12-07T12:00:00Z", head: "abc", commits: [{ id: "abc", subject: "Add workspace chat", author: "Alex Chen", timestamp: "2026-12-02T12:00:00Z" }], articles: [{ headline: "Workspace chat adds task updates", category: "Features", prominence: "major" as const, body: "Users can update task titles and descriptions from workspace chat.\n\nThe tools preserve workspace ownership and validate each request.", commits: ["abc"] }, { headline: "Archive confirmation stays open", category: "Fixes", prominence: "minor" as const, body: "The confirmation stays open while the archive request runs.", commits: ["abc"] }] };
export const Latest: Story = { args: { edition } };
export const Dark: Story = { args: { edition }, globals: { theme: "dark" } };
export const Empty: Story = { args: { edition: { ...edition, articles: [], commits: [] } } };
export const LongHeadline: Story = { args: { edition: { ...edition, articles: [{ ...edition.articles[0], headline: "Workspace conversations now include more detailed task changes and clearer source references for every update" }] } } };

const headlines = ["Workspace chat adds task updates", "Archive confirmation stays open", "Task history becomes easier to scan", "Shared controls simplify settings", "Documentation explains workspace setup", "Generation preserves the previous edition", "Branch selection persists between visits", "Source references show the exact changes", "A smaller header keeps the focus on stories", "Theme controls follow the system preference", "Workspace tools validate task ownership"];
const fullEdition = { ...edition, articles: headlines.map((headline, index) => ({ ...edition.articles[index % 2], headline, body: `${edition.articles[index % 2].body}

The change preserves existing workspace data. Source commits remain available for review.

## Details

- The first detail explains the change.
- The second detail records its limits.`, prominence: index % 5 === 0 ? "major" as const : "minor" as const })) };
export const Grid: Story = { args: { edition: fullEdition } };
export const GridDark: Story = { args: { edition: fullEdition }, globals: { theme: "dark" } };
export const NarrowGrid: Story = { args: { edition: fullEdition }, decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>] };
const manyBriefs = { ...fullEdition, articles: [...fullEdition.articles, ...Array.from({ length: 10 }, (_, index) => ({ ...edition.articles[1], headline: `Additional fix ${index + 1}` }))] };
export const ManyBriefs: Story = { args: { edition: manyBriefs } };
export const MajorOnly: Story = { args: { edition: { ...fullEdition, articles: fullEdition.articles.filter(article => article.prominence === "major") } } };
export const MinorOnly: Story = { args: { edition: { ...manyBriefs, articles: manyBriefs.articles.filter(article => article.prominence === "minor") } } };
export const MissingAuthor: Story = { args: { edition: { ...edition, commits: edition.commits.map(({ id, timestamp, subject }) => ({ id, timestamp, subject })) } } };
export const MultipleAuthors: Story = { args: { edition: { ...edition, commits: [...edition.commits, { id: "def", timestamp: "2026-12-03T12:00:00Z", subject: "Improve task updates", author: "Sam Patel" }], articles: [{ ...edition.articles[0], commits: ["abc", "def"] }] } } };
export const PaginationAndReading: Story = {
  args: { edition: manyBriefs },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const major = within(canvas.getByRole("region", { name: "Major stories" }));
    const minor = within(canvas.getByRole("region", { name: "Fixes and updates" }));
    await expect(major.getAllByRole("article")).toHaveLength(3);
    await expect(minor.getAllByRole("article")).toHaveLength(5);
    await expect(minor.getByRole("heading", { name: "Fixes & updates" })).toBeVisible();
    const top = within(minor.getByRole("navigation", { name: "Minor story pages" }));
    await expect(top.getByRole("button", { name: "Previous minor stories" })).toBeDisabled();
    await userEvent.click(top.getByRole("button", { name: "Next minor stories" }));
    await expect(top.getByText("Briefs 2 of 4")).toBeVisible();
    await expect(major.getAllByRole("article")).toHaveLength(3);
    const read = minor.getByRole("button", { name: `Read story: ${headlines[7]}` });
    await userEvent.click(read);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(within(dialog).getByRole("heading", { name: headlines[7] })).toBeVisible();
    await expect(within(dialog).getByText("Based on source commit authors.")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(read).toHaveFocus());
    for (let next = 0; next < 2; next++) await userEvent.click(top.getByRole("button", { name: "Next minor stories" }));
    await expect(minor.getAllByRole("article")).toHaveLength(3);
    await expect(top.getByRole("button", { name: "Next minor stories" })).toBeDisabled();
    const lead = major.getByRole("button", { name: `Read story: ${headlines[0]}` });
    lead.focus(); await userEvent.keyboard("{Enter}");
    await expect(await within(canvasElement.ownerDocument.body).findByRole("dialog")).toBeVisible();
    await userEvent.keyboard("{Escape}");
  },
};

export const LongWorkspaceName: Story = { args: { edition, workspaceName: "DevelopmentPlatformWithAVeryLongWorkspaceNameWithoutSpaces" }, decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>] };

const headerActions = <GenerationControls input={{ startDate: "2026-11-07", endDate: "2026-12-07", timezone: "Africa/Johannesburg", branch: "main", tool: "codex", model: "gpt-6.1-sol", effort: "medium" }} onChange={() => {}} onGenerate={() => {}} />;
export const GenerationSettings: Story = {
  args: { edition, headerActions },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole("button", { name: "Generation settings" });
    await expect(trigger.closest("header")).toContainElement(canvas.getByRole("heading", { name: "Todai" }));
    await userEvent.click(trigger);
    const dialog = await within(canvasElement.ownerDocument.body).findByRole("dialog", { name: "Generation settings" });
    await expect(within(dialog).getByLabelText("Start date")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(trigger).toHaveFocus());
  },
};
export const GenerationSettingsDark: Story = { ...GenerationSettings, globals: { theme: "dark" } };
export const GenerationSettingsNarrow: Story = { ...GenerationSettings, decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>] };
export const BeforeFirstEdition: Story = { ...GenerationSettings, args: { edition: null, headerActions } };

export const BriefCards: Story = {
  args: { edition: manyBriefs },
  play: async ({ canvasElement }) => {
    const briefs = within(within(canvasElement).getByRole("region", { name: "Fixes and updates" }));
    const article = briefs.getAllByRole("article")[0];
    const button = within(article).getByRole("button");
    await expect(getComputedStyle(article).borderBottomWidth).toBe("0px");
    await expect(parseFloat(getComputedStyle(button).borderRadius)).toBeGreaterThan(0);
    button.focus();
    await expect(button).toHaveFocus();
    await userEvent.hover(button);
  },
};
export const BriefCardsDark: Story = { ...BriefCards, globals: { theme: "dark" } };

export const EditionMetadata: Story = {
  args: { edition: { ...edition, startDate: "2026-11-01" } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("01 Nov 26 - 07 Dec 26")).toBeVisible();
    await expect(canvas.queryByText(/^Generated /)).not.toBeInTheDocument();
    canvas.getByText("main · Africa/Johannesburg").focus();
    const tooltip = await within(canvasElement.ownerDocument.body).findByRole("tooltip");
    await expect(tooltip).toHaveTextContent("Generated 07/12/2026, 14:00:00 (Africa/Johannesburg)");
    await userEvent.keyboard("{Escape}");
  },
};

export const StablePaginationHeight: Story = {
  args: { edition: { ...edition, articles: Array.from({ length: 6 }, (_, index) => ({ ...edition.articles[1], headline: index === 5 ? "Short fix" : "A longer fix description that wraps across several lines in a narrow journal column" })) } },
  decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>],
  play: async ({ canvasElement }) => {
    const region = within(canvasElement).getByRole("region", { name: "Fixes and updates" });
    const initialHeight = region.getBoundingClientRect().height;
    const next = within(region).getByRole("button", { name: "Next minor stories" });
    const initialTop = next.getBoundingClientRect().top;
    await userEvent.click(next);
    await expect(within(region).getAllByRole("article")).toHaveLength(1);
    await expect(region.getBoundingClientRect().height).toBe(initialHeight);
    await expect(next.getBoundingClientRect().top).toBe(initialTop);
    await userEvent.click(within(region).getByRole("button", { name: "Previous minor stories" }));
    await expect(region.getBoundingClientRect().height).toBe(initialHeight);
  },
};

export const DateBadges: Story = {
  args: { edition: { ...edition, startDate: "2026-11-07" }, headerActions },
  play: async ({ canvasElement }) => {
    const badges = await within(canvasElement).findByRole("group", { name: "Edition details" });
    await expect(within(badges).getByText("1 month")).toBeVisible();
    await expect(badges.children).toHaveLength(3);
  },
};
export const DateBadgesDark: Story = { ...DateBadges, globals: { theme: "dark" } };
export const DateBadgesNarrow: Story = { ...DateBadges, decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>] };

export const LongBranchBadge: Story = { args: { edition: { ...edition, branch: "feature/a-very-long-remote-branch-name-for-journal-generation" }, headerActions }, decorators: [Story => <div style={{ maxWidth: 380 }}><Story /></div>] };
export const LongBranchBadgeDark: Story = { ...LongBranchBadge, globals: { theme: "dark" } };
