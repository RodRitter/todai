"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { notifyOperation, toast } from "@/components/ui/toast";

export type TaskMergeOptions = { sourceBranch: string; currentBranch: string | null; branches: string[] };
export type TaskMergeActions = {
  options: () => Promise<TaskMergeOptions>;
  merge: (targetBranch: string) => Promise<void>;
};

export function TaskMergeDialog({ source, actions, onClose, disabled }: {
  source: string; actions: TaskMergeActions; onClose: () => void; disabled: boolean;
}) {
  const id = useId();
  const [loadOptions] = useState(() => actions.options);
  const [options, setOptions] = useState<TaskMergeOptions>();
  const [target, setTarget] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadOptions().then(result => {
      if (cancelled) return;
      setOptions(result);
      setTarget(result.currentBranch && result.branches.includes(result.currentBranch) ? result.currentBranch : "");
    }).catch(error => {
      if (cancelled) return;
      setFailed(true);
      toast.error(error instanceof Error ? error.message : "Could not load branches.");
    });
    return () => { cancelled = true; };
  }, [attempt, loadOptions]);
  return <Dialog open onOpenChange={open => { if (!open && !pending) onClose(); }}>
    <DialogContent layout="prompt" closeDisabled={pending} aria-busy={pending || (!options && !failed)}>
      <DialogHeader>
        <DialogTitle>Merge task branch</DialogTitle>
        <DialogDescription>Todai commits task changes and switches the workspace to the target branch. After a successful merge, it removes the task worktree and source branch. Ignored files and caches are removed.</DialogDescription>
      </DialogHeader>
      <div className="space-y-2"><Label htmlFor={`${id}-source`}>Source branch</Label><Input id={`${id}-source`} value={source} readOnly /></div>
      <div className="space-y-2"><Label htmlFor={`${id}-target`}>Target branch</Label>
        <NativeSelect id={`${id}-target`} value={target} disabled={pending || !options} onChange={event => setTarget(event.target.value)}>
          <option value="">{options ? "Select a target branch" : "Loading branches…"}</option>
          {options?.branches.map(branch => <option key={branch} value={branch}>{branch}</option>)}
        </NativeSelect>
      </div>
      <DialogFooter>
        {failed && <Button size="sm" variant="outline" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>Retry loading branches</Button>}
        <Button size="sm" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
        <Button size="sm" disabled={disabled || pending || !target || !options} onClick={async () => {
          setPending(true);
          try {
            await notifyOperation(() => actions.merge(target), {
              loading: "Merging task branch…", success: "Task branch merged and removed.",
              error: error => error instanceof Error ? error.message : "Could not merge the task branch.",
            });
            onClose();
          } catch { /* The toast reports the failure. Keep the dialog open for retry. */ }
          finally { setPending(false); }
        }}>{pending ? "Merging…" : "Merge and clean up"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
