"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { type AgentFileName } from "@/domain/workspace-instructions";
import { workspaceFetch, selectedWorkspaceId } from "@/lib/workspace-fetch";
import { WorkspaceLink } from "@/components/workspace-selection";
import { Button } from "@/components/ui/button";
import { NavigationTree, NavigationTreeRow } from "@/components/ui/navigation-tree";
import { toast } from "@/components/ui/toast";

export function AgentFilesNavigation({ activeFile, initialFiles }: { activeFile?: string; initialFiles?: AgentFileName[] }) {
  const [files, setFiles] = useState<AgentFileName[]>(initialFiles ?? []);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (initialFiles || !selectedWorkspaceId()) return;
    const controller = new AbortController();
    workspaceFetch("/api/workspace/instructions", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("Could not load Agent Files.");
      const result: AgentFileName[] = await response.json();
      if (!controller.signal.aborted) { setFiles(result); setFailed(false); }
    }).catch(() => {
      if (!controller.signal.aborted) { setFailed(true); toast.error("Could not load Agent Files."); }
    });
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.removeEventListener("focus", refresh); };
  }, [initialFiles, attempt]);
  if (!files.length && !failed) return null;
  return <NavigationTree label="Agent Files" compactOnMobile>
    {files.map((name) => <NavigationTreeRow key={name}>
      <Button align="navigation" size="sm" variant={activeFile === name ? "secondary" : "ghost"} className="min-w-0 flex-1" asChild>
        <WorkspaceLink href={`/agent-files/${name}`} aria-label={name} aria-current={activeFile === name ? "page" : undefined}>
          <FileText /><span className="hidden truncate md:inline">{name}</span>
        </WorkspaceLink>
      </Button>
    </NavigationTreeRow>)}
    {failed && <Button size="sm" variant="ghost" onClick={() => setAttempt((value) => value + 1)}>Retry Agent Files</Button>}
  </NavigationTree>;
}
