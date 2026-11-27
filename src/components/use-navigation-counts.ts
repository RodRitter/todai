"use client";

import { useEffect, useState } from "react";
import { selectedWorkspaceId, workspaceFetch } from "@/lib/workspace-fetch";

export type NavigationCounts = Partial<Record<"chat" | "agents" | "artifacts" | "memory", number>>;
const sources = {
  chat: "/api/workspace-chats",
  agents: "/api/agents",
  artifacts: "/api/artifacts",
  memory: "/api/memory?view=entries",
} as const;

export function useNavigationCounts(provided?: NavigationCounts) {
  const [counts, setCounts] = useState<NavigationCounts>({});
  useEffect(() => {
    if (provided || !selectedWorkspaceId()) return;
    let controller: AbortController | undefined;
    const refresh = () => {
      if (document.hidden) return;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      for (const [key, url] of Object.entries(sources)) {
        void workspaceFetch(url, { signal: request.signal, cache: "no-store" })
          .then(async (response) => {
            if (!response.ok) throw new Error("Could not load count.");
            const data = await response.json();
            const count = key === "memory" ? data.total : Array.isArray(data) ? data.length : undefined;
            if (!request.signal.aborted) setCounts((current) => ({ ...current, [key]: count }));
          }).catch(() => {
            if (!request.signal.aborted) setCounts((current) => ({ ...current, [key]: undefined }));
          });
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 10000);
    window.addEventListener("todai:workspace-data-changed", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller?.abort();
      window.clearInterval(timer);
      window.removeEventListener("todai:workspace-data-changed", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [provided]);
  return provided ?? counts;
}
