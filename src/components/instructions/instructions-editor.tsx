"use client";

import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Markdown } from "@/components/ui/markdown";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { AgentFileName, WorkspaceInstructions } from "@/domain/workspace-instructions";

export function InstructionsEditor({ name = "AGENTS.md", file, draft, loading, busy, onChange, onSave, onReload }: {
  name?: AgentFileName;
  file: WorkspaceInstructions | null;
  draft: string;
  loading: boolean;
  busy: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onReload: () => void;
}) {
  if (loading) return <p role="status">Loading {name}…</p>;
  if (!file) return <Button onClick={onReload}>Retry loading {name}</Button>;
  return <Card elevation="flat" className="h-full min-h-0 overflow-hidden" aria-busy={busy}>
    <CardHeader className="shrink-0"><CardTitle>{name}</CardTitle><CardDescription>{file.path}</CardDescription></CardHeader>
    <CardContent className="min-h-0 flex-1 overflow-hidden">
      <Tabs defaultValue="preview" className="flex h-full min-h-0 flex-col">
        <TabsList className="shrink-0 self-start" aria-label={`${name} view`}>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="source">Edit source</TabsTrigger>
        </TabsList>
        <TabsContent value="preview" className="mt-4 min-h-0 flex-1 overflow-hidden">
          <ScrollArea className="h-full"><Markdown>{draft}</Markdown></ScrollArea>
        </TabsContent>
        <TabsContent value="source" className="mt-4 min-h-0 flex-1 overflow-hidden">
          <Textarea aria-label={`${name} Markdown source`} variant="code" sizing="fill" spellCheck={false} value={draft} disabled={busy} onChange={(event) => onChange(event.target.value)} />
        </TabsContent>
      </Tabs>
    </CardContent>
    <CardFooter className="shrink-0"><Button disabled={busy || draft === file.content} onClick={onSave}><Save />Save</Button><Button variant="outline" disabled={busy} onClick={onReload}>Reload file</Button></CardFooter>
  </Card>;
}
