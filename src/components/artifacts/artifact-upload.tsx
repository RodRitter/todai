"use client";

import { useId, useRef, useState } from "react";
import { Info, Paperclip, Upload } from "lucide-react";
import { MAX_ARTIFACT_BYTES, type Artifact } from "@/domain/artifact";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "@/components/ui/toast";
import { AttachmentRow } from "./attachment-row";

type UploadItem = { id: string; file: File; artifact?: Artifact; state: "pending" | "ready" | "failed" | "unsupported"; detail: string; note?: string };

export function ArtifactUpload({ onSelect, disabled, onBusyChange }: {
  onSelect: (artifact: Artifact) => void; disabled?: boolean; onBusyChange?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const help = useId();
  const change = (id: string, update: Partial<UploadItem>) => setItems((values) => values.map((item) => item.id === id ? { ...item, ...update } : item));
  async function upload(batch: UploadItem[]) {
    if (active.current || disabled) return;
    active.current = true; setBusy(true); onBusyChange?.(true);
    try {
      for (const item of batch) {
        change(item.id, { state: "pending", detail: "Uploading…" });
        let saved = Boolean(item.artifact);
        try {
          if (item.file.size > MAX_ARTIFACT_BYTES) throw new Error("Choose a file of 20 MiB or smaller.");
          let artifact = item.artifact;
          if (!artifact) {
            const form = new FormData();
            form.set("title", item.file.name.slice(0, 300)); form.set("type", "file"); form.set("creator", "You"); form.set("file", item.file);
            const response = await workspaceFetch("/api/attachments", { method: "POST", body: form });
            if (!response.ok) throw new Error((await response.json()).error ?? "Upload failed. Retry this file.");
            artifact = await response.json() as Artifact;
            saved = true;
            change(item.id, { artifact, detail: "Reading…" });
            onSelect(artifact);
          }
          const response = await workspaceFetch(`/api/artifacts/content?${new URLSearchParams({ id: artifact.id })}`);
          if (!response.ok) throw new Error("File saved. Could not prepare agent context. Retry reading.");
          const content = await response.json();
          const state = content.status === "failed" ? "failed" : content.status === "unsupported" ? "unsupported" : "ready";
          change(item.id, { state, detail: content.status === "image" ? "Image ready" : state === "ready" ? content.truncated ? "Partial text" : "Text ready" : state === "failed" ? "Reading failed" : "Download only", note: content.status === "image" ? "Agents can inspect this image. Large images are resized for reading." : content.message });
        } catch (error) {
          const detail = error instanceof Error ? error.message : "Upload failed. Retry this file.";
          change(item.id, { state: "failed", detail: saved ? "Reading failed" : "Upload failed", note: detail });
          toast.error(detail);
        }
      }
    } finally { active.current = false; setBusy(false); onBusyChange?.(false); }
  }
  return <div className="space-y-3">
    <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-label="Choose attachment files" aria-describedby={help} disabled={disabled || busy} onChange={(event) => {
      const batch = Array.from(event.target.files ?? []).map((file): UploadItem => ({ id: crypto.randomUUID(), file, state: "pending", detail: "Waiting…" }));
      event.target.value = "";
      setItems((values) => [...values, ...batch]);
      void upload(batch);
    }} />
    <Button type="button" variant="secondary" size="sm" className="w-full" disabled={disabled || busy} aria-describedby={help} onClick={() => input.current?.click()}><Upload aria-hidden="true" />{busy ? "Uploading files…" : "Upload files"}</Button>
    <div className="flex items-center gap-1">
      <p id={help} className="text-xs text-muted-foreground">20 MiB per file</p>
      <TooltipProvider><Tooltip><TooltipTrigger asChild><Button type="button" size="icon-xs" variant="ghost-muted" aria-label="File reading limits"><Info aria-hidden="true" /></Button></TooltipTrigger><TooltipContent>Agents read DOCX, text-based PDF, TXT, Markdown, JPG, and PNG. Scanned pages, embedded images, and layout may be omitted.</TooltipContent></Tooltip></TooltipProvider>
    </div>
    {items.length > 0 && <div className="space-y-2" aria-label="File uploads">
      {items.map((item) => <AttachmentRow key={item.id} name={item.file.name} state={item.state} detail={item.detail} note={item.note} actions={item.state === "failed" && <Button type="button" size="xs" variant="ghost" disabled={disabled || busy} aria-label={`Retry ${item.file.name}`} onClick={() => void upload([item])}>Retry</Button>} />)}
    </div>}
  </div>;
}

export function AttachmentPicker({ onSelect, disabled, compact, onBusyChange }: {
  onSelect: (file: Artifact) => void; disabled?: boolean; compact?: boolean; onBusyChange?: (busy: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return <Popover open={open} onOpenChange={(value) => { if (!busy) setOpen(value); }}>
    <PopoverTrigger asChild><Button type="button" variant="ghost-muted" size={compact ? "icon-xs" : "icon-sm"} disabled={disabled} aria-label="Attach files" title="Attach files"><Paperclip aria-hidden="true" /></Button></PopoverTrigger>
    <PopoverContent size="wide" align="start" data-reference-picker>
      <ScrollArea className="max-h-[65vh]"><ArtifactUpload disabled={disabled} onSelect={onSelect} onBusyChange={(value) => { setBusy(value); onBusyChange?.(value); }} /></ScrollArea>
    </PopoverContent>
  </Popover>;
}
