"use client";

import { notifyOperation, toast } from "@/components/ui/toast";
import { isRootSkillScope, skillScopeLabels } from "@/domain/skill";
import { ScrollArea } from "@/components/ui/scroll-area";
import { workspaceFetch } from "@/lib/workspace-fetch";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { BookOpen, Lock, RefreshCw, Save, Search } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SkillTree } from "./skill-tree";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Markdown } from "@/components/ui/markdown";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { LocalSkill, SkillScope, SkillsSnapshot } from "@/domain/skill";

async function request<T>(scope: SkillScope, options?: RequestInit): Promise<T> {
  const response = await workspaceFetch(`/api/skills?scope=${scope}`, { cache: "no-store", ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not access skills.");
  return result;
}

export function SkillsPage() {
  const router = useRouter();
  const [pendingDiscard, setPendingDiscard] = useState<(() => void) | null>(null);
  const [snapshots, setSnapshots] = useState<Record<SkillScope, SkillsSnapshot> | null>(null);
  const [scope, setScope] = useState<SkillScope>("todai");
  const [openScope, setOpenScope] = useState<SkillScope | null>("todai");
  const [selected, setSelected] = useState<LocalSkill | null>(null);
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const dirty = selected !== null && draft !== selected.content;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([request<SkillsSnapshot>("workspace", { signal: controller.signal }), request<SkillsSnapshot>("todai", { signal: controller.signal }), request<SkillsSnapshot>("root", { signal: controller.signal }), request<SkillsSnapshot>("root-codex", { signal: controller.signal })]).then(([workspace, todai, root, codex]) => {
      if (controller.signal.aborted) return;
      setSnapshots({ workspace, todai, root, "root-codex": codex });
      const initialScope = todai.skills.length ? "todai" : workspace.skills.length ? "workspace" : root.skills.length ? "root" : "root-codex";
      setScope(initialScope);
      setOpenScope(initialScope);
      const skill = todai.skills[0] ?? workspace.skills[0] ?? root.skills[0] ?? codex.skills[0] ?? null;
      setSelected(skill);
      setDraft(skill?.content ?? "");
      setLoading(false);
    }).catch((error: Error) => {
      if (!controller.signal.aborted) { toast.error(error.message); setLoading(false); }
    });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function requestDiscard(action: () => void) {
    if (saving) return;
    if (dirty) setPendingDiscard(() => action);
    else action();
  }

  async function save() {
    if (!selected || saving || isRootSkillScope(scope)) return;
    setSaving(true);
    try {
      const saved = await notifyOperation(() => request<LocalSkill>(scope, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: selected.id, content: draft, revision: selected.revision, directory: snapshots?.[scope].directory }) }), { loading: "Saving skill…", success: "Skill saved.", error: (error) => error instanceof Error ? error.message : "Could not save skill." });
      setSelected(saved);
      setDraft(saved.content);
      setSnapshots((current) => current && ({ ...current, [scope]: { ...current[scope], skills: current[scope].skills.map((item) => item.id === saved.id ? saved : item) } }));
    } catch { /* notifyOperation reports the failure. */ }
    finally { setSaving(false); }
  }

  return (
    <div onClickCapture={(event) => {
      const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="/"]');
      if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") return;
      if (saving || dirty) {
        event.preventDefault();
        const href = link.getAttribute("href")!;
        requestDiscard(() => router.push(href));
      }
    }}>
      <AppShell screen="skills" headerActions={
        <Button size="sm" variant="ghost" disabled={loading || saving} onClick={() => requestDiscard(() => {
          setLoading(true); setAttempt((value) => value + 1);
        })}><RefreshCw /> Refresh</Button>
      }>
        <main className="space-y-4 p-4 md:p-8" aria-label="Skills">


          {!loading && snapshots && (
            <Card variant="flush" elevation="flat" className="grid min-h-[calc(100svh-8rem)] md:grid-cols-[16rem_minmax(0,1fr)]">
              <aside className="min-w-0 border-b bg-muted/20 md:border-r md:border-b-0" aria-label="Skill library">
                <div className="border-b p-3">
                  <div className="relative"><Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" /><Input variant="search" aria-label="Search skills" placeholder="Find a skill…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
                </div>
                <ScrollArea className="max-h-[calc(100svh-13rem)]"><div className="space-y-1 p-2 py-3">
                  {([{ scope: "workspace", label: "Workspace", data: snapshots.workspace }, { scope: "todai", label: "Todai", data: snapshots.todai }, { scope: "root", label: skillScopeLabels.root, data: snapshots.root }, { scope: "root-codex", label: skillScopeLabels["root-codex"], data: snapshots["root-codex"] }] as const).map((group) => (
                    <SkillTree open={openScope === group.scope} onOpenChange={(open) => setOpenScope(open ? group.scope : null)} key={group.scope} label={group.label} data={group.data} readOnly={isRootSkillScope(group.scope)} search={search} selectedId={scope === group.scope ? selected?.id : undefined} disabled={saving} onSelect={(skill) => {
                      if (selected?.id === skill.id && scope === group.scope) return;
                      requestDiscard(() => {
                        setScope(group.scope); setSelected(skill); setDraft(skill.content);
                      });
                    }} />
                  ))}
                </div></ScrollArea>
              </aside>
              {selected ? <section className="min-w-0" aria-label={`Skill ${selected.id}`}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
                  <div className="min-w-0"><h3 className="font-semibold">{selected.id}</h3><p className="mt-1 text-xs text-muted-foreground" title={selected.path}>{skillScopeLabels[scope]} / {selected.id} / SKILL.md</p></div>
                  <div className="flex items-center gap-2">
                    {isRootSkillScope(scope) && <span className="flex items-center gap-1.5 rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground"><Lock className="size-3" />Read-only</span>}
                    {dirty && <><span className="text-xs text-muted-foreground">Unsaved</span><Button variant="ghost" size="sm" disabled={saving} onClick={() => requestDiscard(() => { setDraft(selected.content); })}>Discard</Button></>}
                    {!isRootSkillScope(scope) && <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}><Save />{saving ? "Saving…" : "Save"}</Button>}
                  </div>
                </div>
                <Tabs defaultValue="preview" className="p-5">
                  <TabsList aria-label="Skill view"><TabsTrigger value="preview">Preview</TabsTrigger><TabsTrigger value="source">{!isRootSkillScope(scope) ? "Edit source" : "View source"}</TabsTrigger></TabsList>
                  <TabsContent value="preview" className="mt-4"><ScrollArea className="max-h-[65vh]"><Markdown>{draft.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "")}</Markdown></ScrollArea></TabsContent>
                  <TabsContent value="source" className="mt-4"><Textarea readOnly={isRootSkillScope(scope)} aria-label="Skill Markdown source" spellCheck={false} variant="code" className="min-h-[55vh]" value={draft} disabled={saving} onChange={(event) => { setDraft(event.target.value); }} /><p className="mt-2 text-xs text-muted-foreground">{!isRootSkillScope(scope) ? "Edit the complete SKILL.md, including its YAML frontmatter." : "Root skill source is read-only."}</p></TabsContent>
                </Tabs>
              </section> : <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground"><BookOpen className="size-8" /><p className="text-sm">Select a skill to view its instructions.</p><p className="max-w-sm text-xs">Add a folder containing SKILL.md to Todai’s or your workspace’s .agents/skills directory to create a local skill.</p></div>}
            </Card>
          )}
        </main>
      </AppShell>
      <DeleteConfirmation
        open={pendingDiscard !== null}
        onOpenChange={(open) => { if (!open) setPendingDiscard(null); }}
        title="Discard unsaved skill changes?"
        description="Your unsaved changes will be lost."
        confirmLabel="Discard"
        busy={saving}
        onConfirm={() => {
          const action = pendingDiscard;
          setPendingDiscard(null);
          action?.();
        }}
      />
    </div>
  );
}
