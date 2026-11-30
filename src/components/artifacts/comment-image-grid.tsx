"use client";

import { useEffect, useState } from "react";
import { artifactPreviewKind, type Artifact, type ArtifactReference } from "@/domain/artifact";
import { workspaceFetch } from "@/lib/workspace-fetch";
import { Button } from "@/components/ui/button";
import { ArtifactViewer } from "./artifact-viewer";

/** Saved image artifacts appear once, after the comment text. */
export function CommentImageGrid({ references }: { references: ArtifactReference[] }) {
  const ids = [...new Set(references.map((reference) => reference.artifactId))];
  return <div aria-label="Comment images" className="grid grid-cols-[repeat(auto-fill,minmax(0,min(100%,12rem)))] items-start justify-items-start gap-2 empty:hidden">
    {ids.map((id) => <CommentImage key={id} id={id} />)}
  </div>;
}

function CommentImage({ id }: { id: string }) {
  const [preview, setPreview] = useState<{ artifact: Artifact; url: string } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    async function load() {
      try {
        const response = await workspaceFetch(`/api/artifacts?${new URLSearchParams({ id })}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load the image reference.");
        const artifact: Artifact = await response.json();
        if (artifactPreviewKind(artifact) !== "image") return;
        const image = await workspaceFetch(`/api/artifacts/download?${new URLSearchParams({ id, preview: "true" })}`, { signal: controller.signal });
        if (!image.ok) throw new Error(`Could not load ${artifact.title}.`);
        const blob = await image.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setPreview({ artifact, url });
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Could not load the image.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [id, attempt]);

  if (error) return <div role="alert" className="space-y-2 rounded-md border border-border p-3 text-sm">
    <p>{error}</p><Button size="sm" variant="outline" onClick={() => { setError(""); setPreview(null); setLoading(true); setAttempt((value) => value + 1); }}>Retry image</Button>
  </div>;
  if (!preview) return loading ? <p role="status" className="text-sm text-muted-foreground">Loading preview…</p> : null;
  return <>
    <button type="button" aria-label={`Open ${preview.artifact.title}`} onClick={() => setOpen(true)}
      className="group w-fit max-w-full min-w-0 cursor-pointer overflow-hidden rounded-md border border-border bg-muted text-left text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
      {/* Stored images use an inert image context. Workspace headers are applied before creating the object URL. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={preview.url} alt={preview.artifact.title} loading="lazy" className="block h-auto max-h-40 w-auto max-w-full" onError={() => setError(`Could not display ${preview.artifact.title}.`)} />
      <span className="block w-0 min-w-full truncate px-3 py-2 text-sm" title={preview.artifact.title}>{preview.artifact.title}</span>
    </button>
    {open && <ArtifactViewer artifact={preview.artifact} onClose={() => setOpen(false)} />}
  </>;
}
