import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import type { Root, RootContent } from "mdast";
import { parseArtifactMention } from "./artifact-mentions.ts";
import type { ArtifactReference } from "./artifact.ts";

const markdown = unified().use(remarkParse).use(remarkGfm);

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
