"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

/** Ordered rows with the same drag targets and insertion marker as board columns. */
export function ReorderableList<T extends { id: string }>({ items, label, disabled, onMove, activation, children }: {
  items: T[];
  label: string;
  disabled: boolean;
  onMove: (source: number, destination: number) => void;
  activation?: { label: (item: T) => string; onActivate: (item: T) => void };
  children: (item: T, index: number) => ReactNode;
}) {
  const helpId = useId();
  const draggedGesture = useRef(false);
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  function insertionIndex(event: DragEvent<HTMLLIElement>, index: number) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return index + (event.clientY >= bounds.top + bounds.height / 2 ? 1 : 0);
  }
  function endDrag() { setDragged(null); setDropIndex(null); }
  return <>
    {activation && <span id={helpId} className="sr-only">Press Alt and an arrow key to move this item up or down.</span>}
    <ol className="divide-y rounded-lg border" aria-label={label} aria-busy={disabled}>
    {items.map((item, index) => <li key={item.id}
      draggable={!disabled}
      onPointerDownCapture={() => { draggedGesture.current = false; }}
      className={`group relative flex items-center gap-2 p-2 transition-colors ${disabled ? "" : "cursor-grab active:cursor-grabbing"} ${dragged === item.id ? "opacity-40" : ""}`}
      onDragStart={(event) => {
        if (disabled || ((event.target as HTMLElement).closest("button, input") && !(event.target as HTMLElement).closest("[data-row-activation]"))) { event.preventDefault(); return; }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", item.id);
        draggedGesture.current = true;
        setDragged(item.id);
      }}
      onDragOver={(event) => {
        if (disabled || !dragged) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        const insertion = insertionIndex(event, index);
        const source = items.findIndex((entry) => entry.id === dragged);
        setDropIndex(insertion === source || insertion === source + 1 ? null : insertion);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropIndex(null);
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled && dragged) {
          const source = items.findIndex((entry) => entry.id === dragged);
          const insertion = insertionIndex(event, index);
          if (source !== -1) onMove(source, insertion > source ? insertion - 1 : insertion);
        }
        endDrag();
      }}
      onDragEnd={endDrag}
    >
      {(dropIndex === index || (index === items.length - 1 && dropIndex === items.length)) && <span aria-hidden="true" className={`pointer-events-none absolute -inset-x-px z-10 h-0.5 rounded-full bg-primary ${dropIndex === index ? "-top-px" : "-bottom-px"}`} />}
      {activation && <button
        type="button"
        data-row-activation
        aria-label={activation.label(item)}
        aria-haspopup="dialog"
        aria-describedby={helpId}
        disabled={disabled}
        className="absolute inset-0 cursor-pointer hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed"
        onClick={(event) => {
          if (!disabled && (!draggedGesture.current || event.detail === 0)) activation.onActivate(item);
        }}
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
          event.preventDefault();
          const destination = index + (event.key === "ArrowUp" ? -1 : 1);
          if (!disabled && destination >= 0 && destination < items.length) onMove(index, destination);
        }}
      />}
      <GripVertical className="pointer-events-none relative size-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
      <div className={activation ? "pointer-events-none relative min-w-0 flex-1 [&_button]:pointer-events-auto" : "min-w-0 flex-1"}>
        {children(item, index)}
      </div>
    </li>)}
  </ol>
  </>;
}
