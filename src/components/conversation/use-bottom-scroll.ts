"use client";

import { useLayoutEffect, useRef } from "react";
import { isConversationInputActive } from "@/components/ui/message";

export function useBottomScroll(active: boolean, followChanges = true) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = viewport.current;
    const body = content.current;
    if (!active || !node || !body) return;
    node.scrollTo({ top: node.scrollHeight, behavior: "instant" });
    let frame: number | undefined;
    const follow = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = undefined;
        // Inputs inside the feed keep their position. The external composer must
        // still allow the feed to follow when its expansion shrinks the viewport.
        const editingInFeed = node.contains(node.ownerDocument.activeElement) && isConversationInputActive(node.ownerDocument);
        if (!node.dataset.scrollPreserving && !editingInFeed) {
          node.scrollTo({
            top: node.scrollHeight,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
          });
        }
      });
    };
    let height = node.clientHeight;
    const resize = new ResizeObserver(() => {
      const wasAtBottom = node.scrollTop + height >= node.scrollHeight - 2;
      const heightChanged = height !== node.clientHeight;
      height = node.clientHeight;
      if (followChanges || (heightChanged && wasAtBottom)) follow();
    });
    if (followChanges) resize.observe(body);
    resize.observe(node);
    const mutations = new MutationObserver(records => {
      const contentChanged = records.some(record => {
        const element = record.target instanceof Element ? record.target : record.target.parentElement;
        return !element?.closest('[data-slot="trace-duration"]');
      });
      if (followChanges && contentChanged) follow();
    });
    if (followChanges) mutations.observe(body, { childList: true, characterData: true, subtree: true });
    const resume = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-slot="message-reply-composer"]')) follow();
    };
    if (followChanges) node.ownerDocument.addEventListener("focusout", resume);
    return () => {
      resize.disconnect();
      mutations.disconnect();
      node.ownerDocument.removeEventListener("focusout", resume);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [active, followChanges]);

  return { viewport, content };
}
