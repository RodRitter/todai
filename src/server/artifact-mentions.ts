import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent } from "mdast";
import { parseArtifactMention } from "../domain/artifact-mentions.ts";
import type { ArtifactReference } from "../domain/artifact.ts";

// Match the saved comment renderer, including entities and reference-style links.
const markdown = unified().use(remarkParse).use(remarkGfm);

// Agents can confuse attachment IDs with artifact IDs. Keep file references as
// filenames, without changing real artifact citations or Markdown code examples.
export function attachmentMentionNames(body: string, filename: (id: string) => string | undefined): string {
  const tree = markdown.parse(body);
  const definitions = new Map<string, string>();
  const edits: { start: number; end: number; text: string }[] = [];
  function visit(node: Root | RootContent, action: (node: Root | RootContent) => void) {
    action(node);
    if ("children" in node) for (const child of node.children) visit(child, action);
  }
  visit(tree, (node) => {
    if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  visit(tree, (node) => {
    const path = node.type === "link" ? node.url : node.type === "linkReference" ? definitions.get(node.identifier) : undefined;
    const ref = path ? parseArtifactMention(path) : undefined;
    const name = ref ? filename(ref.artifactId) : undefined;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (name !== undefined && start !== undefined && end !== undefined)
      edits.push({ start, end, text: name.replace(/([\\`*_{}\[\]()<>!#|])/g, "\\$1") });
  });
  for (const edit of edits.sort((a, b) => b.start - a.start))
    body = body.slice(0, edit.start) + edit.text + body.slice(edit.end);
  return body;
}

export function artifactMentions(body: string): ArtifactReference[] {
  const tree = markdown.parse(body);
  const definitions = new Map<string, string>();
  const references: ArtifactReference[] = [];
  function visit(node: Root | RootContent, action: (node: Root | RootContent) => void) {
    action(node);
    if ("children" in node) for (const child of node.children) visit(child, action);
  }
  visit(tree, (node) => {
    if (node.type === "definition" && !definitions.has(node.identifier)) definitions.set(node.identifier, node.url);
  });
  visit(tree, (node) => {
    const path = node.type === "link" ? node.url : node.type === "linkReference" ? definitions.get(node.identifier) : undefined;
    if (!path?.startsWith("#artifact/")) return;
    const ref = parseArtifactMention(path);
    if (!ref) throw new Error("Choose a valid artifact reference.");
    references.push(ref);
  });
  return references;
}
