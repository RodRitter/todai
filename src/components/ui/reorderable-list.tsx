"use client";

import { useState, type DragEvent, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

/** Ordered rows with the same drag targets and insertion marker as board columns. */
export function ReorderableList<T extends { id: string }>({ items, label, disabled, onMove, children }: {
  items: T[];
  label: string;
  disabled: boolean;
  onMove: (source: number, destination: number) => void;
  children: (item: T, index: number) => ReactNode;
}) {
  const [dragged, setDragged] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  function insertionIndex(event: DragEvent<HTMLLIElement>, index: number) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return index + (event.clientY >= bounds.top + bounds.height / 2 ? 1 : 0);
  }
  function endDrag() { setDragged(null); setDropIndex(null); }
  return <ol className="divide-y rounded-lg border" aria-label={label} aria-busy={disabled}>
    {items.map((item, index) => <li key={item.id}
      draggable={!disabled}
      className={`group relative flex items-center gap-2 p-2 transition-colors ${disabled ? "" : "cursor-grab active:cursor-grabbing"} ${dragged === item.id ? "opacity-40" : ""}`}
      onDragStart={(event) => {
        if (disabled || (event.target as HTMLElement).closest("button, input")) { event.preventDefault(); return; }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", item.id);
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
      <GripVertical className="size-4 shrink-0 text-muted-foreground/50" aria-hidden="true" />
      {children(item, index)}
    </li>)}
  </ol>;
}
