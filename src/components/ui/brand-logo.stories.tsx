import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { BrandLogo } from "./brand-logo";

const meta = {
  title: "Brand/Logo",
  component: BrandLogo,
  parameters: { layout: "centered" },
  tags: ["autodocs"],
} satisfies Meta<typeof BrandLogo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Wordmark: Story = {};
export const WordmarkDark: Story = { globals: { theme: "dark" } };
export const Welcome: Story = { args: { size: "large" } };
export const WelcomeDark: Story = { ...Welcome, globals: { theme: "dark" } };
export const Symbol: Story = { args: { variant: "symbol" } };
export const SymbolDark: Story = { ...Symbol, globals: { theme: "dark" } };
