import assert from "node:assert/strict";
import test from "node:test";
import { MarkdownManager } from "@tiptap/markdown";
import StarterKit from "@tiptap/starter-kit";
import { artifactMentions, attachmentMentionNames } from "./artifact-mentions.ts";
import { artifactMentionPath } from "../domain/artifact-mentions.ts";

test("editor Markdown round trips preserve document citations and other reference kinds", () => {
  const markdown = new MarkdownManager({ extensions: [StarterKit] });
  const path = artifactMentionPath({ artifactId: "artifact-one" });
  assert.equal(path, "#artifact/artifact-one");
  const doc = { type: "doc", content: [{ type: "paragraph", content: [
    { type: "text", text: "Design [draft] & notes", marks: [{ type: "link", attrs: { href: path } }] },
    { type: "text", text: " and " },
    { type: "text", text: "@Reviewer", marks: [{ type: "link", attrs: { href: "#agent/reviewer" } }] },
  ] }] };
  const saved = markdown.serialize(doc);
  const reloaded = markdown.serialize(markdown.parse(saved));
  assert.deepEqual(artifactMentions(reloaded), [{ artifactId: "artifact-one" }]);
  assert.match(reloaded, /#agent\/reviewer/);
  assert.match(reloaded, /Design/);
});

test("Markdown reference links are tracked but code examples, images and ordinary links are not", () => {
  const body = '[Evidence][ref]\n\n[ref]: #artifact/one/rev\n\n`[example](#artifact/invalid)`\n\n```md\n[example](#artifact/invalid)\n```\n\n![image](#artifact/invalid) [external](https://example.com/#artifact/invalid)';
  assert.deepEqual(artifactMentions(body), [{ artifactId: "one" }]);
});

test("entity-escaped Markdown citations receive the same associations as rendered mentions", () => {
  assert.deepEqual(artifactMentions('[Evidence](#art&#105;fact/one/rev)'), [{ artifactId: "one" }]);
});

test("attachment names replace Markdown links while preserving other citations and code", () => {
  const body = '[File](#art&#105;fact/file) [File][ref]\n\n[ref]: #artifact/file\n\n`[File](#artifact/file)`\n\n[Report](#artifact/report) [Unknown](#artifact/unknown)';
  const result = attachmentMentionNames(body, (id) => id === "file" ? "requirements[1].txt" : undefined);
  assert.ok(result.startsWith('requirements\\[1\\].txt requirements\\[1\\].txt'));
  assert.ok(result.includes('`[File](#artifact/file)`'));
  assert.deepEqual(artifactMentions(result), [{ artifactId: "report" }, { artifactId: "unknown" }]);
});
