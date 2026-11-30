import { createHash } from "node:crypto";
import { join } from "node:path";
import sharp from "sharp";
import { Worker } from "node:worker_threads";
import type { Artifact, TaskArtifact } from "../domain/artifact.ts";
import type { ArtifactStore } from "./artifact-store.ts";

export const EXTRACTOR_VERSION = "1";
export const MAX_EXTRACTED_CHARACTERS = 1_000_000;
export const MAX_CONTEXT_CHARACTERS = 32_000;
export type ArtifactContent = {
  status: "ready" | "unsupported" | "failed" | "image";
  text: string;
  truncated: boolean;
  pages?: { page: number; start: number; end: number }[];
  message?: string;
};
export type AttachmentContext = {
  artifactId: string; attachmentId?: string; name: string; mediaType: string | null;
  source: { task: boolean; commentIds: string[] };
  status: ArtifactContent["status"] | "deferred";
  text: string; truncated: boolean; nextOffset?: number; message?: string;
  pages?: ArtifactContent["pages"];
};

export function contentKind(artifact: Artifact) {
  if (artifact.type === "link") return "unsupported";
  if (artifact.type === "text" || artifact.type === "markdown") return "text";
  const mediaType = artifact.mediaType?.toLowerCase();
  const extension = artifact.filename?.split(".").at(-1)?.toLowerCase();
  if (["txt", "md", "markdown"].includes(extension ?? "") || ["text/plain", "text/markdown"].includes(mediaType ?? "")) return "text";
  if (extension === "pdf" || mediaType === "application/pdf") return "pdf";
  if (extension === "docx" || mediaType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (["png", "jpg", "jpeg"].includes(extension ?? "") || ["image/png", "image/jpeg"].includes(mediaType ?? "")) return "image";
  return "unsupported";
}

export function imageMediaType(bytes: Uint8Array) {
  if (Buffer.from(bytes.subarray(0, 8)).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  throw new Error("This file is not a valid PNG or JPEG image.");
}

// Parse outside the server thread. Termination bounds time, including ZIP expansion.
const workerSource = `
const { parentPort, workerData } = require('node:worker_threads');
(async () => {
  const { kind, bytes, modulePath, maximum } = workerData;
  let text = '', pages;
  let truncated = false;
  if (kind === 'docx') {
    const result = await require(modulePath).extractRawText({ buffer: Buffer.from(bytes) });
    text = result.value;
    truncated = text.length > maximum;
    text = text.slice(0, maximum);
  } else {
    const { pathToFileURL } = require('node:url');
    const pdfjs = await import(pathToFileURL(modulePath).href);
    const standardFontDataUrl = require('node:path').resolve(require('node:path').dirname(modulePath), '../../standard_fonts') + '/';
    const loading = pdfjs.getDocument({ standardFontDataUrl, data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false, stopAtErrors: true });
    const pdf = await loading.promise;
    pages = [];
    try {
      for (let page = 1; page <= Math.min(pdf.numPages, 200); page++) {
        const content = await (await pdf.getPage(page)).getTextContent();
        const start = text.length;
        const value = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\\n' : ' ') : '').join('') + '\\n';
        text += value.slice(0, maximum - text.length);
        pages.push({ page, start, end: text.length });
        if (text.length >= maximum) { truncated = true; break; }
      }
      truncated ||= pdf.numPages > 200;
    } finally { await loading.destroy(); }
  }
  parentPort.postMessage({ status: text.trim() ? 'ready' : 'unsupported', text, truncated, pages,
    message: !text.trim() ? 'No text was found. Scanned pages and embedded images are not read automatically.' : 'Text extraction does not preserve all layout, diagrams, or embedded images.' });
})().catch(() => parentPort.postMessage({ status: 'failed', text: '', truncated: false, message: 'Could not read this document. It may be damaged, encrypted, or too complex.' }));
`;

export async function extractContent(artifact: Artifact, bytes: Buffer, signal?: AbortSignal): Promise<ArtifactContent> {
  signal?.throwIfAborted();
  const kind = contentKind(artifact);
  if (kind === "unsupported") return { status: "unsupported", text: "", truncated: false, message: "Content reading is not supported. The original file remains available." };
  if (kind === "image") {
    try { imageMediaType(bytes); await sharp(bytes, { limitInputPixels: 40_000_000 }).metadata(); return { status: "image", text: "", truncated: false, message: "Use read_artifact_image to inspect this image." }; }
    catch { return { status: "failed", text: "", truncated: false, message: "This file is not a valid PNG or JPEG image." }; }
  }
  if (kind === "text") {
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return { status: "ready", text: text.slice(0, MAX_EXTRACTED_CHARACTERS), truncated: text.length > MAX_EXTRACTED_CHARACTERS };
    } catch { return { status: "failed", text: "", truncated: false, message: "Save this text file with UTF-8 encoding, then upload it again." }; }
  }
  // Resolve worker dependencies at runtime; bundlers must not rewrite this require.
  const nativeRequire = process.getBuiltinModule("module").createRequire(join(process.cwd(), "package.json"));
  const modulePath = nativeRequire.resolve(kind === "docx" ? "mammoth" : "pdfjs-dist/legacy/build/pdf.mjs");
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerSource, { eval: true, workerData: { kind, bytes, modulePath, maximum: MAX_EXTRACTED_CHARACTERS }, resourceLimits: { maxOldGenerationSizeMb: 256 } });
    let done = false;
    const finish = (result?: ArtifactContent) => {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort", abort);
      void worker.terminate();
      if (signal?.aborted) reject(signal.reason);
      else resolve(result ?? { status: "failed", text: "", truncated: false, message: "Document reading exceeded its time or memory limit. The original file remains available." });
    };
    const abort = () => finish();
    const timeout = setTimeout(() => finish(), 10_000);
    signal?.addEventListener("abort", abort, { once: true });
    worker.once("message", finish);
    worker.once("error", () => finish());
    worker.once("exit", () => finish());
  });
}

export async function readArtifactContent(store: ArtifactStore, artifactId: string, signal?: AbortSignal) {
  const artifact = store.read(artifactId);
  if (artifact.type === "link") return { status: "unsupported", text: "", truncated: false, message: "External links are not fetched automatically." } satisfies ArtifactContent;
  const { bytes } = store.download(artifactId);
  const hash = createHash("sha256").update(bytes).update(JSON.stringify([artifact.type, artifact.mediaType, artifact.filename])).digest("hex");
  const cached = store.cachedContent(artifactId, hash, EXTRACTOR_VERSION);
  if (cached) return cached;
  const content = await extractContent(artifact, bytes, signal);
  signal?.throwIfAborted();
  if (content.status !== "failed") store.cacheContent(artifactId, hash, EXTRACTOR_VERSION, content);
  return content;
}

export function contentSlice(content: ArtifactContent, offset = 0, limit = 12_000) {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 12_000) throw new Error("Use a nonnegative integer offset and a limit from 1 to 12000.");
  const text = content.text.slice(offset, offset + limit);
  const nextOffset = offset + text.length < content.text.length ? offset + text.length : undefined;
  return { ...content, text, offset, nextOffset, totalCharacters: content.text.length, truncated: content.truncated || nextOffset !== undefined,
    pages: content.pages?.filter((page) => page.end > offset && page.start < offset + text.length) };
}

export async function attachmentContext(store: ArtifactStore, links: TaskArtifact[], commentId?: string | null, signal?: AbortSignal): Promise<AttachmentContext[]> {
  let remaining = MAX_CONTEXT_CHARACTERS;
  const result: AttachmentContext[] = [];
  const priority = (link: TaskArtifact) => link.comments.some((item) => item.commentId === commentId) ? 0 : link.explicit ? 1 : 2;
  const deadline = Date.now() + 20_000;
  for (const link of [...links].sort((a, b) => priority(a) - priority(b))) {
    signal?.throwIfAborted();
    const base = { artifactId: link.artifact.id, ...(link.artifact.attachment ? { attachmentId: link.artifact.id } : {}), name: link.artifact.filename ?? link.artifact.title, mediaType: link.artifact.mediaType,
      source: { task: link.explicit, commentIds: link.comments.map((item) => item.commentId) } };
    if (!remaining || Date.now() >= deadline) {
      result.push({ ...base, status: "deferred", text: "", truncated: true, nextOffset: 0, message: "Read this attachment with the artifact tools." });
      continue;
    }
    const content = await readArtifactContent(store, link.artifact.id, signal);
    const text = content.text.slice(0, remaining);
    remaining -= text.length;
    result.push({ ...base, ...content, text, truncated: content.truncated || text.length < content.text.length,
      nextOffset: text.length < content.text.length ? text.length : undefined,
      pages: content.pages?.filter((page) => page.start < text.length) });
  }
  return result;
}

export async function artifactImage(bytes: Buffer) {
  imageMediaType(bytes);
  const data = await sharp(bytes, { limitInputPixels: 40_000_000 }).timeout({ seconds: 10 }).rotate()
    .resize({ width: 1536, height: 1536, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer();
  return { type: "image" as const, mimeType: "image/jpeg", data: data.toString("base64") };
}
