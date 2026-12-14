"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { notifyOperation, toast } from "@/components/ui/toast";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { type AgentFileName, type WorkspaceInstructions } from "@/domain/workspace-instructions";
import { InstructionsEditor } from "./instructions-editor";

async function request(name: AgentFileName, options?: RequestInit): Promise<WorkspaceInstructions> {
  const response = await workspaceFetch(`/api/workspace/instructions?file=${encodeURIComponent(name)}`, { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Could not access ${name}.`);
  return result;
}

export function InstructionsPage({ name = "AGENTS.md" }: { name?: AgentFileName }) {
  const router = useRouter();
  const [file, setFile] = useState<WorkspaceInstructions | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null);
  const dirty = file !== null && file.exists && file.content !== draft;

  useEffect(() => {
    const controller = new AbortController();
    request(name, { signal: controller.signal }).then((result) => {
      if (controller.signal.aborted) return;
      setFile(result); setDraft(result.content); setLoading(false);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) { toast.error(error.message); setLoading(false); }
    });
    return () => controller.abort();
  }, [attempt, name]);

  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);

  function guard(action: () => void) {
    if (busy) return;
    if (dirty) setPendingDiscard(() => action);
    else action();
  }

  async function save(content: string) {
    if (!file || busy) return;
    setBusy(true);
    try {
      const saved = await notifyOperation(() => request(name, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: file.path, revision: file.revision, content }) }), {
        loading: `Saving ${name}…`, success: `${name} saved.`, error: (error) => error instanceof Error ? error.message : `Could not save ${name}.`,
      });
      setFile(saved); setDraft(saved.content);
    } catch { /* The toast shows the failure. Preserve the draft. */ }
    finally { setBusy(false); }
  }

  return <div onClickCapture={(event) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="/"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") return;
    if (dirty || busy) { event.preventDefault(); guard(() => router.push(link.getAttribute("href")!)); }
  }}>
    <AppShell screen="agent-files" headerTitle={name}><main className="mx-auto flex h-[calc(100dvh-3.5rem)] min-h-0 max-w-5xl flex-col p-4 md:p-8" aria-label={`Workspace ${name}`}>
      <InstructionsEditor name={name} file={file} draft={draft} loading={loading} busy={busy} onChange={setDraft} onSave={() => void save(draft)} onReload={() => guard(() => { setLoading(true); setAttempt((value) => value + 1); })} />
    </main></AppShell>
    <DeleteConfirmation open={pendingDiscard !== null} onOpenChange={(open) => { if (!open) setPendingDiscard(null); }} title="Discard unsaved changes?" description={`Your unsaved ${name} changes will be lost.`} confirmLabel="Discard" busy={busy} onConfirm={() => { const action = pendingDiscard; setPendingDiscard(null); action?.(); }} />
  </div>;
}
