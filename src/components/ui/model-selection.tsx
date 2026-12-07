"use client";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { executionTools } from "@/domain/column-agent";
import type { ChatModel } from "@/domain/workspace-chat";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuItem } from "@/components/ui/dropdown-menu";
export function ModelSelection({ selection, locked, onChange, onCustom }: { selection: ChatModel; locked?: boolean; onChange: (model: ChatModel) => void | Promise<void>; onCustom: (tool: ChatModel["tool"]) => void }) {
  return <>          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost-muted" size="xs" weight="normal" className="min-w-0 max-w-full" disabled={locked} aria-label={`Model: ${selection.tool}, ${selection.model}`}><span className="truncate">{selection.model}</span><ChevronDown /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start"><DropdownMenuRadioGroup value={`${selection.tool}:${selection.model}`} onValueChange={value => { const [tool, ...model] = value.split(":"); void onChange({ tool: tool as ChatModel["tool"], model: model.join(":"), effort: (executionTools.find(item => item.value === tool)!.efforts as readonly string[]).includes(selection.effort) ? selection.effort : "medium" }); }}>
              {executionTools.map(tool => <DropdownMenuGroup key={tool.value}><DropdownMenuLabel>{tool.label}</DropdownMenuLabel>{tool.models.map(model => <DropdownMenuRadioItem key={model} value={`${tool.value}:${model}`}>{model}</DropdownMenuRadioItem>)}
              <DropdownMenuItem onSelect={() => { onCustom(tool.value); }}>Custom {tool.label} model…</DropdownMenuItem></DropdownMenuGroup>)}
            </DropdownMenuRadioGroup></DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost-muted" size="xs" weight="normal" disabled={locked} aria-label={`Effort: ${selection.effort}`}>Effort {selection.effort}<ChevronDown /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start"><DropdownMenuRadioGroup value={selection.effort} onValueChange={effort => void onChange({ ...selection, effort: effort as ChatModel["effort"] })}>
              <DropdownMenuLabel>Reasoning effort</DropdownMenuLabel>
              {executionTools.find(tool => tool.value === selection.tool)!.efforts.map(effort => <DropdownMenuRadioItem key={effort} value={effort}>{effort}</DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup></DropdownMenuContent>
          </DropdownMenu>
</>;
}
