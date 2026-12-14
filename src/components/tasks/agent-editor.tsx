"use client";

import { WorkspaceLink as Link } from "@/components/workspace-selection";
import { useRef, useState } from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent, useDialogExit,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { DescriptionEditor } from "./description-editor";
import { notifyOperation } from "@/components/ui/toast";
import {
  AgentValidationError,
  executionTools,
  parseAgentProfile,
  type AgentProfile,
  type ExecutionTool,
  type ExecutorStatus,
} from "@/domain/column-agent";

export function AgentEditor({
  agent,
  defaultExecutor = "codex",
  executorStatuses = [],  onClose,
  onSave,
}: {
  agent?: AgentProfile;
  defaultExecutor?: ExecutionTool;
  executorStatuses?: ExecutorStatus[];
  onClose: () => void;
  onSave: (agent: AgentProfile) => Promise<void>;
}) {
  const exit = useDialogExit(onClose);
  const [selectedTool, setSelectedTool] = useState(
    () =>
      executionTools.find((tool) => tool.value === (agent?.tool ?? defaultExecutor)) ??
      executionTools[0],
  );
  const [instructions, setInstructions] = useState(agent?.instructions ?? "");
  const [model, setModel] = useState(agent?.model ?? "");
  const [effort, setEffort] = useState<AgentProfile["effort"]>(agent?.effort ?? "medium");
  const [permissions, setPermissions] = useState<AgentProfile["permissions"]>(agent?.permissions ?? selectedTool.defaultPermissions);
  const [requireApprovalBeforeEdits, setRequireApprovalBeforeEdits] = useState(agent?.requireApprovalBeforeEdits ?? false);
  const form = useRef<HTMLFormElement>(null);
  const savedAgent = useRef(agent);
  const draftId = useRef<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AgentValidationError | null>(null);
  async function save(close = true) {
    if (saving.current || !form.current) return;
    if (!close && instructions === (savedAgent.current?.instructions ?? "")) return;
    const data = new FormData(form.current);
    let draft: AgentProfile;
    try {
      draft = parseAgentProfile(!close && savedAgent.current ? { ...savedAgent.current, instructions } : {
        ...Object.fromEntries(data),
        requireApprovalBeforeEdits,
        instructions,
        id: savedAgent.current?.id ?? (draftId.current ??= crypto.randomUUID()),
      });
    } catch (error) {
      setError(error as AgentValidationError);
      return;
    }
    setError(null);
    saving.current = true;
    setBusy(true);
    try {
      await notifyOperation(() => onSave(draft), {
        loading: "Saving agent…",
        success: "Agent saved.",
        error:
          "Could not save agent. Check local database access and try again. Your draft is still open.",
      });
      savedAgent.current = draft;
      if (close) exit.close();
    } catch {
      /* Keep the draft available for retry. */
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={exit.open}
      onOpenChange={(open) => {
        if (!open && !saving.current) exit.close();
      }}
    >
      <DialogContent onCloseAutoFocus={exit.onCloseAutoFocus} closeDisabled={busy} size="large" layout="workspace">
        <DialogHeader>
          <DialogTitle>{agent ? "Edit agent" : "Create agent"}</DialogTitle>
          <DialogDescription className="sr-only">
            Configure this reusable agent.
          </DialogDescription>
        </DialogHeader>
        <form ref={form} onSubmit={(event) => { event.preventDefault(); void save(); }} noValidate className="flex min-h-0 flex-col">
          <ScrollArea className="min-h-0 flex-1" fade="vertical" fadeSize="sm">
          <fieldset disabled={busy} className="space-y-4 px-4 pt-1 pb-6">
            <div className="space-y-2">
              <Label htmlFor="agent-name">Agent name</Label>
              <Input
                id="agent-name"
                name="name"
                defaultValue={agent?.name ?? ""}
                required
                aria-invalid={error?.field === "name"}
                aria-describedby={
                  error?.field === "name" ? "agent-name-error" : undefined
                }
                onChange={() => setError(null)}
              />
              {error?.field === "name" && (
                <p
                  id="agent-name-error"
                  role="alert"
                  className="text-sm text-destructive"
                >
                  {error.message}
                </p>
              )}
            </div>
            <div
              role="group"
              aria-label="Execution settings"
              className="space-y-4 rounded-lg bg-muted/50 p-3"
            >
              <div className="space-y-2">
                <Label htmlFor="agent-tool">Execution tool</Label>
                <NativeSelect
                  id="agent-tool"
                  name="tool"
                  value={selectedTool.value}
                  onChange={(event) => {
                    const nextTool = executionTools.find(
                      (tool) => tool.value === event.target.value,
                    );
                    if (nextTool && nextTool.value !== selectedTool.value) {
                      setSelectedTool(nextTool);
                      setModel("");
                      setEffort("medium");
                      setPermissions(nextTool.defaultPermissions);
                      setError(null);
                    }
                  }}
                >
                  {executionTools.map((tool) => (
                    <option key={tool.value} value={tool.value}>
                      {tool.label}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="space-y-2">
                <Label htmlFor="agent-model">Model</Label>
                <Combobox
                  id="agent-model"
                  name="model"
                  options={selectedTool.models}
                  value={model}
                  required
                  disabled={busy}
                  placeholder="Select or enter a model"
                  aria-invalid={error?.field === "model"}
                  aria-describedby={
                    error?.field === "model" ? "agent-model-error" : undefined
                  }
                  onValueChange={(value) => {
                    setModel(value);
                    setError(null);
                  }}
                />
                {error?.field === "model" && (
                  <p
                    id="agent-model-error"
                    role="alert"
                    className="text-sm text-destructive"
                  >
                    {error.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="agent-effort">Effort</Label>
                <NativeSelect
                  id="agent-effort"
                  name="effort"
                  value={effort}
                  onChange={(event) => setEffort(event.target.value as AgentProfile["effort"])}
                >
                  {selectedTool.efforts.map((effort) => (
                    <option key={effort}>{effort}</option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="agent-instructions">Instructions</Label>
              <DescriptionEditor id="agent-instructions" label="Instructions" value={instructions} onChange={setInstructions} disabled={busy} onBlur={() => void save(false)} />
              <p className="text-xs text-muted-foreground">Type $ to tag a skill, or use Add tag. Leave the editor to save instructions.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="agent-permissions">Permissions</Label>
              <NativeSelect
                id="agent-permissions"
                name="permissions"
                value={permissions}
                onChange={(event) => setPermissions(event.target.value as AgentProfile["permissions"])}
                aria-describedby="agent-permissions-help"
              >
                {selectedTool.permissions.map((mode) => <option key={mode.value} value={mode.value}>{mode.label}</option>)}
              </NativeSelect>
            </div>
            <p id="agent-permissions-help" className="text-xs text-muted-foreground">{selectedTool.permissionHelp}</p>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Switch id="agent-edit-approval" checked={requireApprovalBeforeEdits} onCheckedChange={setRequireApprovalBeforeEdits} aria-describedby="agent-edit-approval-help" />
                <Label htmlFor="agent-edit-approval">Require approval before edits</Label>
              </div>
              <p id="agent-edit-approval-help" className="text-xs text-muted-foreground">Instruct the agent to propose changes and pause for your approval before editing files. This uses task feedback; filesystem permissions still apply.</p>
            </div>
            {executorStatuses.filter((status) => status.tool === selectedTool.value && (!status.installed || !status.signedIn)).map((status) => <p key={status.tool} className="text-sm text-muted-foreground">{status.message}</p>)}
            <Link href="/settings?tab=executors" className="text-sm underline">Check executor availability in Settings</Link>
            {error && !error.field && (
              <p role="alert" className="text-sm text-destructive">
                {error.message}
              </p>
            )}
            </fieldset>
          </ScrollArea>
            <DialogFooter variant="task">
              <DialogClose asChild>
                <Button size="sm" type="button" variant="ghost" disabled={busy}>
                  Cancel
                </Button>
              </DialogClose>
              <Button size="sm" type="submit" disabled={busy}>Save agent</Button>
            </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
