"use client";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { useSelectedWorkspace } from "@/components/workspace-selection";
import { Newspaper } from "./newspaper";
import { Button } from "@/components/ui/button";
import { GenerationControls } from "./generation-controls";
import { notifyOperation, toast } from "@/components/ui/toast";
import { lastNewspaperBranch, rememberNewspaperBranch } from "@/lib/newspaper-preferences";
import { selectedWorkspaceId, workspaceFetch } from "@/lib/workspace-fetch";
import { executionTools } from "@/domain/column-agent";
import type { NewspaperRequest, NewspaperState } from "@/domain/newspaper";
const date = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
async function request(input?: NewspaperRequest, signal?: AbortSignal): Promise<NewspaperState> {
  const response = await workspaceFetch("/api/todai-times", { signal, ...(input ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) } : {}) });
  const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not load Dev Journal."); return result;
}
export function TimesPage() {
  const workspaceName = useSelectedWorkspace()?.name ?? "Dev Journal";
  const [state, setState] = useState<NewspaperState>({ edition: null, running: false, error: null, jobId: null });
  const [input, setInput] = useState<NewspaperRequest | null>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => { const timer = setTimeout(() => { const end = new Date(), start = new Date(); start.setDate(1); start.setMonth(end.getMonth() - 1); start.setDate(Math.min(end.getDate(), new Date(end.getFullYear(), end.getMonth(), 0).getDate())); setInput({ startDate: date(start), endDate: date(end), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, branch: lastNewspaperBranch(selectedWorkspaceId()), tool: "codex", model: executionTools[0].models[0], effort: "medium" }); }, 0); return () => clearTimeout(timer); }, []);
  useEffect(() => {
    const controller = new AbortController(); let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try { const next = await request(undefined, controller.signal); if (controller.signal.aborted) return; setState(next); setFailed(false); if (next.error) toast.error(next.error, { id: "times-generation-error" }); timer = setTimeout(load, next.running ? 1500 : 10000); }
      catch { if (!controller.signal.aborted) { setFailed(true); toast.error("Could not load Dev Journal."); } }
    }
    void load(); return () => { controller.abort(); clearTimeout(timer); };
  }, [attempt]);
  const generation = useRef<AbortController | null>(null);
  useEffect(() => () => generation.current?.abort(), []);
  async function generate() {
    if (!input || busy || state.running) return;
    setBusy(true);
    const controller = new AbortController(); generation.current = controller;
    try { await notifyOperation(async () => {
      let next = await request(input, controller.signal); setState(next);
      while (next.running) { await new Promise(resolve => setTimeout(resolve, 1500)); next = await request(undefined, controller.signal); setState(next); }
      if (next.error) throw new Error(next.error);
    }, { loading: "Generating Dev Journal…", success: "Dev Journal is ready.", error: error => error instanceof Error ? error.message : "Generation failed." }); }
    catch { /* The shared notification reports the failure. */ } finally { setBusy(false); }
  }
  const generationControls = input && <GenerationControls input={input} busy={busy || state.running} onGenerate={() => void generate()} onChange={next => {
      setInput(next);
      if (next.branch !== input.branch) rememberNewspaperBranch(selectedWorkspaceId(), next.branch);
    }} />;
  return <AppShell screen="times" headerTitle={workspaceName}><main className="p-4 md:p-8">
    {failed && <Button variant="outline" onClick={() => setAttempt(a => a + 1)}>Retry loading Dev Journal</Button>}
    <Newspaper edition={state.edition} workspaceName={workspaceName} headerActions={generationControls} />
  </main></AppShell>;
}
