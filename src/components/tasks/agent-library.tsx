"use client";

import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { CountBadge } from "@/components/ui/count-badge";
import { ReorderableList } from "@/components/ui/reorderable-list";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { Button } from "@/components/ui/button";
import { notifyOperation } from "@/components/ui/toast";
import { AgentEditor } from "./agent-editor";
import { executorLabel, type ExecutionTool, type ExecutorStatus, type AgentProfile, type ColumnAssignment } from "@/domain/column-agent";

export function AgentLibrary({
  initialAgents = [],
  initialAssignments = [],
  persistence,
  defaultExecutor = "codex",
  executorStatuses = [],
}: {
  defaultExecutor?: ExecutionTool;
  executorStatuses?: ExecutorStatus[];
  initialAgents?: AgentProfile[];
  initialAssignments?: (ColumnAssignment & { boardId?: string; boardName?: string })[];
  persistence?: {
    save: (agent: AgentProfile) => Promise<AgentProfile>;
    delete: (id: string) => Promise<void>;
    reorder?: (ids: string[]) => Promise<AgentProfile[]>;
  };
}) {
  const [agents, setAgents] = useState(initialAgents);
  const [assignments, setAssignments] = useState(initialAssignments);
  const [editing, setEditing] = useState<AgentProfile | null | undefined>(
    undefined,
  );
  const [pendingDelete, setPendingDelete] = useState<AgentProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const deleting = useRef(false);

  const reordering = useRef(false);

  async function moveAgent(index: number, target: number) {
    if (busy || reordering.current) return;
    const next = [...agents];
    if (target < 0 || target >= next.length || target === index) return;
    const [agent] = next.splice(index, 1);
    next.splice(target, 0, agent);
    reordering.current = true;
    setBusy(true);
    try {
      await notifyOperation(async () => {
        const saved = persistence?.reorder ? await persistence.reorder(next.map((agent) => agent.id)) : next;
        setAgents(saved);
      }, {
        loading: "Saving agent order…",
        success: "Agent order saved.",
        error: "Could not reorder agents. Try again.",
      });
    } catch {
      /* Keep the saved order available for retry. */
    } finally {
      reordering.current = false;
      setBusy(false);
    }
  }

  async function deleteAgent(agent: AgentProfile) {
    if (deleting.current) return;
    deleting.current = true;
    setBusy(true);
    try {
      await notifyOperation(
        async () => {
          await persistence?.delete(agent.id);
          setPendingDelete(null);
          setAgents((current) =>
            current.filter((item) => item.id !== agent.id),
          );
          setAssignments((current) =>
            current.filter((item) => item.agentId !== agent.id),
          );
        },
        {
          loading: "Deleting agent…",
          success: "Agent deleted and removed from its columns.",
          error: "Could not delete agent. Try again or reload to check.",
        },
      );
    } catch {
      /* Keep the saved agent visible on failure. */
    } finally {
      deleting.current = false;
      setBusy(false);
    }
  }

  return (
    <AppShell
      screen="agents"
      headerActions={
        <Button size="sm" disabled={busy} onClick={() => setEditing(null)}>
          <Plus /> New agent
        </Button>
      }
    >
      <main className="p-4 md:p-8" aria-label="Agents">
        <div className="max-w-5xl">
          {agents.length ? (
            <ReorderableList items={agents} label="Agent order" disabled={busy} onMove={(source, destination) => void moveAgent(source, destination)}>
              {(agent, index) => {
                const boardCount = new Set(assignments
                  .filter((item) => item.agentId === agent.id)
                  .map((item) => item.boardId ?? item.boardName ?? "current")).size;
                return (
                    <section
                      aria-label={agent.name}
                      className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto]"
                    >
                      <h2 className="pointer-events-none relative col-start-1 min-w-0 break-words text-sm font-medium">
                        {agent.name}
                      </h2>
                      <p className="pointer-events-none relative col-start-1 min-w-0 break-words text-xs text-muted-foreground md:col-start-auto">
                        {executorLabel(agent.tool)} · {agent.model} · {agent.effort}
                        {executorStatuses.some((status) => status.tool === agent.tool && (!status.installed || !status.signedIn)) && <span className="block">Executor unavailable — check Settings → AI tools</span>}
                      </p>
                      <div className="col-start-1 md:col-start-auto">
                        <CountBadge count={`${boardCount} Boards`} />
                      </div>
                      <div className="col-start-2 row-start-1 row-span-3 flex gap-0.5 md:col-start-auto md:row-auto md:row-span-1">
                        <Button size="icon-xs" variant="ghost" aria-label={`Move ${agent.name} up`} title="Move up" disabled={busy || index === 0} onClick={() => void moveAgent(index, index - 1)}>
                          <ChevronUp className="size-3.5" />
                        </Button>
                        <Button size="icon-xs" variant="ghost" aria-label={`Move ${agent.name} down`} title="Move down" disabled={busy || index === agents.length - 1} onClick={() => void moveAgent(index, index + 1)}>
                          <ChevronDown className="size-3.5" />
                        </Button>
                        <Button size="icon-xs" variant="ghost" aria-label={`Edit ${agent.name}`} aria-haspopup="dialog" disabled={busy} onClick={() => setEditing(agent)}>
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost-destructive"
                          aria-label="Delete agent"
                          title="Delete agent"
                          disabled={busy}
                          onClick={() => setPendingDelete(agent)}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </section>
                );
              }}
            </ReorderableList>
          ) : (
            <div className="px-4 py-6 text-sm text-muted-foreground">
              No agents yet. Create an agent to get started.
            </div>
          )}
        </div>
        {editing !== undefined && (
          <AgentEditor
            agent={editing ?? undefined}
            defaultExecutor={defaultExecutor}
            executorStatuses={executorStatuses}
            onClose={() => setEditing(undefined)}
            onSave={async (agent) => {
              const saved = persistence ? await persistence.save(agent) : agent;
              setAgents((current) =>
                current.some((item) => item.id === saved.id)
                  ? current.map((item) => (item.id === saved.id ? saved : item))
                  : [...current, saved],
              );
            }}
          />
        )}
        <DeleteConfirmation
          open={pendingDelete !== null}
          onOpenChange={(open) => { if (!open) setPendingDelete(null); }}
          title="Delete agent?"
          description={`Delete “${pendingDelete?.name ?? ""}” and remove it from its columns? This cannot be undone.`}
          busy={busy}
          onConfirm={() => { if (pendingDelete) void deleteAgent(pendingDelete); }}
        />
      </main>
    </AppShell>
  );
}
