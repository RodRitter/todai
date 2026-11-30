"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { closeHistory } from "@tiptap/pm/history";
import { Popover as Primitive } from "radix-ui";
import { Ellipsis, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { notifyOperation } from "@/components/ui/toast";
import { setRefineTextEnabled, useRefineTextEnabled } from "@/lib/editor-features";
import { refinementTransaction } from "@/lib/refine-selection";
import { workspaceFetch } from "@/lib/workspace-fetch";

export const EditorTaskTitle = createContext("");

export function EditorFeatures({ editor, disabled, busy, onBusyChange, id }: { editor: Editor | null; disabled: boolean; busy: boolean; onBusyChange: (busy: boolean) => void; id: string }) {
  const enabled = useRefineTextEnabled();
  return <>
    <Popover>
      <PopoverTrigger asChild><Button type="button" variant="ghost-muted" size="icon-sm" aria-label="Text input options" disabled={disabled || busy}>
        <Ellipsis aria-hidden="true" />
      </Button></PopoverTrigger>
      <PopoverContent data-reference-picker="" data-reference-editor={id} aria-label="Text input options" onClick={event => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <Label htmlFor={`${id}-refine-switch`}>Refine Text</Label>
          <Switch id={`${id}-refine-switch`} checked={enabled} disabled={busy} aria-describedby={`${id}-refine-help`} onCheckedChange={value => {
            void notifyOperation(() => setRefineTextEnabled(value), {
              loading: "Saving text options…", success: value ? "Refine Text enabled." : "Refine Text disabled.",
              error: "Could not save text options. Check browser storage and try again.",
            }).catch(() => {});
          }} />
        </div>
        <Label asChild variant="metadata"><p id={`${id}-refine-help`}>Select text to improve its wording. This option applies to all text editors.</p></Label>
      </PopoverContent>
    </Popover>
    {enabled && editor && !disabled && <RefineSelection editor={editor} onBusyChange={onBusyChange} />}
  </>;
}

function RefineSelection({ editor, onBusyChange }: { editor: Editor; onBusyChange: (busy: boolean) => void }) {
  const title = useContext(EditorTaskTitle);
  const state = useEditorState({ editor, selector: ({ editor }) => ({
    from: editor.state.selection.from, to: editor.state.selection.to, doc: editor.state.doc, focused: editor.isFocused,
  }) });
  const [dismissed, setDismissed] = useState<typeof state | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); onBusyChange(false); }, [onBusyChange]);
  const anchor = useMemo(() => ({ current: {
    contextElement: editor.view.dom,
    getBoundingClientRect: () => {
      const position = editor.view.coordsAtPos(editor.state.selection.from);
      return new DOMRect(position.left, position.top, 0, position.bottom - position.top);
    },
  } }), [editor]);
  const ownsFocus = state.focused || (typeof document !== "undefined" &&
    document.activeElement?.closest("[data-reference-editor]")?.getAttribute("data-reference-editor") === editor.view.dom.id);
  const visible = (ownsFocus || busy) && state.from !== state.to && !!state.doc.textBetween(state.from, state.to).trim() &&
    !(dismissed?.from === state.from && dismissed.to === state.to && dismissed.doc === state.doc);

  async function refine() {
    if (request.current || !visible || !editor.isEditable) return;
    const original = editor.state.doc;
    const selected = original.textBetween(state.from, state.to, "\n");
    // Keep boundary spaces outside the replacement so adjacent words cannot join.
    const from = state.from + (selected.match(/^[ \t]+/)?.[0].length ?? 0);
    const to = state.to - (selected.match(/[ \t]+$/)?.[0].length ?? 0);
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    editor.setEditable(false, false);
    onBusyChange(true);
    try {
      await notifyOperation(async () => {
        const selectedText = editor.markdown!.serialize({ type: "doc", content: original.slice(from, to).content.toJSON() });
        const response = await workspaceFetch("/api/refine-text", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ draft: editor.getMarkdown(), selectedText, title }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Could not refine text. Try again.");
        if (controller.signal.aborted || editor.isDestroyed) throw new Error("Text refinement was cancelled.");
        if (!editor.state.doc.eq(original)) throw new Error("The draft changed. Select the text again to retry.");
        if (typeof result.text !== "string" || !result.text.trim()) throw new Error("The model returned no text. Try again.");
        const replacement = editor.schema.nodeFromJSON(editor.markdown!.parse(result.text.trim()));
        editor.view.dispatch(refinementTransaction(editor.state, from, to, replacement));
        editor.commands.focus();
        editor.view.dispatch(closeHistory(editor.state.tr));
      }, {
        loading: "Refining text…", success: "Text refined. Use Undo to restore the original text.",
        error: error => error instanceof Error ? error.message : "Could not refine text. Try again.",
      });
    } catch { /* The operation notification reports the failure. */ }
    finally {
      request.current = null; setBusy(false); onBusyChange(false);
      requestAnimationFrame(() => { if (!editor.isDestroyed && editor.isEditable) editor.commands.focus(); });
    }
  }

  return <Popover open={visible} onOpenChange={open => { if (!open && !busy) setDismissed(state); }}>
    <Primitive.Anchor virtualRef={anchor} />
    <PopoverContent size="action" side="top" align="start" data-reference-picker="" data-reference-editor={editor.view.dom.id}
      aria-label="Selected text actions" onClick={event => event.stopPropagation()}
      onOpenAutoFocus={event => event.preventDefault()} onCloseAutoFocus={event => event.preventDefault()}
      onInteractOutside={event => { if (event.target instanceof Node && editor.view.dom.contains(event.target)) event.preventDefault(); }}>
      <Button type="button" variant="ghost" size="sm" disabled={busy} aria-busy={busy}
        onMouseDown={event => event.preventDefault()} onClick={() => void refine()}>
        <Sparkles aria-hidden="true" />{busy ? "Refining text…" : "Refine Text"}
      </Button>
    </PopoverContent>
  </Popover>;
}
