import type { Root } from "mdast";

interface MarkdownNode {
  type: string;
  value?: string;
  children?: MarkdownNode[];
}

// Remove hidden comments before Markdown creates separator text nodes.
export function remarkOmitComments() {
  return (tree: Root) => {
    function removeComments(node: MarkdownNode): boolean {
      if (node.type === "html" && node.value?.startsWith("<!--") && !node.value.replace(/<!--[\s\S]*?-->/g, "").trim()) return false;
      if (node.children) {
        const count = node.children.length;
        node.children = node.children.filter(removeComments);
        if (node.type === "paragraph" && count !== node.children.length && node.children.every((child) => child.type === "text" && !child.value?.trim())) return false;
      }
      return true;
    }
    removeComments(tree);
  };
}
