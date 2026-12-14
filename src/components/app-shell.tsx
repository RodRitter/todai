"use client";

import { AgentFilesNavigation } from "./instructions/agent-files-navigation";
import { CountBadge } from "./ui/count-badge";
import { useNavigationCounts, type NavigationCounts } from "./use-navigation-counts";
import { SidebarDivider, SidebarPanel } from "./ui/sidebar-panel";
import { BoardNavigation } from "./tasks/board-navigation";
import { WorkspaceLink as Link } from "@/components/workspace-selection";
import { useState, type ReactNode } from "react";
import { Newspaper, BookOpen, Bot, MessageSquare, Brain, Files, PanelLeft, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WorkspaceSwitcher } from "@/components/workspace-selection";
import { ExecutionActivity } from "@/components/execution-activity";
import { ServerNotifications } from "@/components/server-notifications";

import { TrackedCredits } from "./tracked-credits";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { BrandLogo } from "@/components/ui/brand-logo";

export function AppShell({
  children,
  headerActions,
  headerTitle,
  screen = "board",
  navigationCounts,
}: {
  children: ReactNode;
  navigationCounts?: NavigationCounts;
  headerActions?: ReactNode;
  headerTitle?: string;
  screen?: "agent-files" | "times" | "chat" | "board" | "agents" | "skills" | "artifacts" | "memory" | "settings";
}) {
  const counts = useNavigationCounts(navigationCounts);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-svh">
      <aside
        id="app-sidebar"
        aria-label="Sidebar"
        aria-hidden={!sidebarOpen}
        inert={!sidebarOpen}
        className={`shrink-0 overflow-hidden transition-[width] duration-250 ease-in-out motion-reduce:transition-none ${sidebarOpen ? "w-16 md:w-60" : "w-0"}`}
      >
        <SidebarPanel
          className={`transition-[transform,opacity] duration-250 ease-in-out motion-reduce:transition-none ${sidebarOpen ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0"}`}
        >
          <div className="flex h-14 items-center justify-center border-b px-4 md:justify-start">
            <BrandLogo variant="symbol" className="md:hidden" />
            <BrandLogo className="hidden md:block" />
          </div>
          <WorkspaceSwitcher />
          <nav className="p-3" aria-label="Main navigation">
            <BoardNavigation active={screen === "board"} />
            <AgentFilesNavigation activeFile={screen === "agent-files" ? headerTitle : undefined} />
            <SidebarDivider />
            <Button align="navigation" variant={screen === "chat" ? "secondary" : "ghost"} className="mt-1" asChild>
              <Link href="/chat" aria-current={screen === "chat" ? "page" : undefined} className="relative" aria-label="Chat" aria-description={counts.chat === undefined ? undefined : `${counts.chat} conversations`}><MessageSquare /><span className="hidden md:inline">Chat</span>
                {counts.chat !== undefined && <CountBadge count={counts.chat} variant="navigation" />}</Link>
            </Button>
            <Button align="navigation"
              variant={screen === "agents" ? "secondary" : "ghost"}
              className="mt-1"
              asChild
            >
              <Link
                href="/agents"
                aria-current={screen === "agents" ? "page" : undefined}
                className="relative" aria-label="Agents" aria-description={counts.agents === undefined ? undefined : `${counts.agents} agents`}
              >
                <Bot />
                <span className="hidden md:inline">Agents</span>
                {counts.agents !== undefined && <CountBadge count={counts.agents} variant="navigation" />}
              </Link>
            </Button>
            <Button align="navigation"
              variant={screen === "skills" ? "secondary" : "ghost"}
              className="mt-1"
              asChild
            >
              <Link href="/skills" aria-current={screen === "skills" ? "page" : undefined} aria-label="Skills">
                <BookOpen />
                <span className="hidden md:inline">Skills</span>
              </Link>
            </Button>
            <Button align="navigation" variant={screen === "artifacts" ? "secondary" : "ghost"} className="mt-1" asChild>
              <Link href="/artifacts" aria-current={screen === "artifacts" ? "page" : undefined} className="relative" aria-label="Artifacts" aria-description={counts.artifacts === undefined ? undefined : `${counts.artifacts} artifacts`}>
                <Files /><span className="hidden md:inline">Artifacts</span>
                {counts.artifacts !== undefined && <CountBadge count={counts.artifacts} variant="navigation" />}
              </Link>
            </Button>
            <Button align="navigation" variant={screen === "memory" ? "secondary" : "ghost"} className="mt-1" asChild>
              <Link href="/memory" aria-current={screen === "memory" ? "page" : undefined} className="relative" aria-label="Memory" aria-description={counts.memory === undefined ? undefined : `${counts.memory} memories`}>
                <Brain /><span className="hidden md:inline">Memory</span>
                {counts.memory !== undefined && <CountBadge count={counts.memory} variant="navigation" />}
              </Link>
            </Button>
            <Button align="navigation"
              variant={screen === "settings" ? "secondary" : "ghost"}
              className="mt-1"
              asChild
            >
              <Link
                href="/settings"
                aria-current={screen === "settings" ? "page" : undefined}
                aria-label="Settings"
              >
                <Settings />
                <span className="hidden md:inline">Settings</span>
              </Link>
            </Button>
            <SidebarDivider />
            <Button align="navigation" variant={screen === "times" ? "secondary" : "ghost"} className="mt-1" asChild>
              <Link href="/dev-journal" aria-current={screen === "times" ? "page" : undefined} aria-label="Dev Journal"><Newspaper /><span className="hidden md:inline">Dev Journal</span></Link>
            </Button>
          </nav>
        </SidebarPanel>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center gap-3 border-b px-4">
          <Button
            variant="ghost"
            size="icon"
            aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
            aria-expanded={sidebarOpen}
            aria-controls="app-sidebar"
            onClick={() => setSidebarOpen((current) => !current)}
          >
            <PanelLeft />
          </Button>
          {screen !== "board" && <h1 className="min-w-0 truncate text-sm font-medium" title={headerTitle}>
            {headerTitle ?? (screen === "times" ? "Dev Journal" : screen === "chat" ? "Chat" : screen === "settings"
              ? "Settings"
              : screen === "agents"
                ? "Agents"
                : screen === "skills"
                  ? "Skills"
                  : screen === "artifacts"
                    ? "Artifacts"
                    : screen === "memory"
                      ? "Memory"
                      : "Task board")}
          </h1>}
          <TrackedCredits />
          <div className="ml-auto flex items-center gap-2">
            {headerActions}
            <ExecutionActivity />
            <ServerNotifications />
            <ThemeSwitcher />
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
