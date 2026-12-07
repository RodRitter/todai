"use client";
import { useState } from "react";
import { SlidersHorizontal, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ModelSelection } from "@/components/ui/model-selection";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from "@/components/ui/tooltip";
import type { NewspaperRequest } from "@/domain/newspaper";

export function GenerationControls({ input, busy, onChange, onGenerate, defaultOpen = false }: {
  input: NewspaperRequest; busy?: boolean; onChange: (input: NewspaperRequest) => void; onGenerate: () => void; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return <Dialog open={open} onOpenChange={setOpen}>
    <TooltipProvider><Tooltip><TooltipTrigger asChild><DialogTrigger asChild>
      <Button variant="ghost" size="icon" aria-label={busy ? "Generation settings: generating edition" : "Generation settings"}>
        {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <SlidersHorizontal />}
      </Button>
    </DialogTrigger></TooltipTrigger><TooltipContent>Generation settings</TooltipContent></Tooltip></TooltipProvider>
    <DialogContent size="wide" layout="prompt">
      <DialogHeader><DialogTitle>Generation settings</DialogTitle><DialogDescription>Choose the dates, branch on origin, and model. Generation fetches the latest remote history.</DialogDescription></DialogHeader>
    <form className="space-y-4" onSubmit={e => { e.preventDefault(); setOpen(false); onGenerate(); }} aria-label="Journal generation">
      <fieldset disabled={busy} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div><Label htmlFor="times-start">Start date</Label><Input id="times-start" type="date" required max={input.endDate} value={input.startDate} onChange={e => onChange({ ...input, startDate: e.target.value })} /></div>
        <div><Label htmlFor="times-end">End date</Label><Input id="times-end" type="date" required min={input.startDate} value={input.endDate} onChange={e => onChange({ ...input, endDate: e.target.value })} /></div>
        <div><Label htmlFor="times-branch">Branch on origin</Label><Input id="times-branch" required value={input.branch} onChange={e => onChange({ ...input, branch: e.target.value })} /></div>
        <div><Label htmlFor="times-model">Model ID</Label><Input id="times-model" required value={input.model} onChange={e => onChange({ ...input, model: e.target.value })} /></div>
        <div className="flex flex-wrap items-center gap-2 sm:col-span-2"><ModelSelection selection={input} locked={busy} onChange={model => onChange({ ...input, ...model })} onCustom={tool => onChange({ ...input, tool, model: "", effort: "medium" })} /></div>
      </fieldset>
      <Label variant="metadata">Dates use {input.timezone}. History comes from the selected workspace repository.</Label>
      <DialogFooter><Button type="submit" size="sm" disabled={busy}>{busy ? "Generating…" : "Generate"}</Button></DialogFooter>
    </form>
    </DialogContent>
  </Dialog>;
}
