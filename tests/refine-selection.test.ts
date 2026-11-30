import assert from "node:assert/strict";
import test from "node:test";
import { getSchema } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { MarkdownManager } from "@tiptap/markdown";
import { EditorState } from "@tiptap/pm/state";
import { history, undo } from "@tiptap/pm/history";
import { refinementTransaction } from "../src/lib/refine-selection.ts";

const extensions = [StarterKit];
const schema = getSchema(extensions);
const markdown = new MarkdownManager({ extensions });
const parse = (text: string) => schema.nodeFromJSON(markdown.parse(text));

test("refinement replaces only the selected sentence and Undo restores it", () => {
  const original = parse("Before. this are unclear. After.");
  let state = EditorState.create({ doc: original, plugins: [history()] });
  state = state.apply(refinementTransaction(state, 9, 26, parse("This is clear.")));
  assert.equal(markdown.serialize(state.doc.toJSON()), "Before. This is clear. After.");
  assert.equal(state.doc.childCount, 1);
  assert.ok(undo(state, transaction => { state = state.apply(transaction); }));
  assert.ok(state.doc.eq(original));
});

test("refinement keeps links and formatting outside the selection", () => {
  const original = parse("**Before.** this are unclear. [After.](https://example.com)");
  const state = EditorState.create({ doc: original });
  const next = state.apply(refinementTransaction(state, 9, 26, parse("This is **clear**.")));
  assert.equal(markdown.serialize(next.doc.toJSON()), "**Before.** This is **clear**. [After.](https://example.com)");
});

test("refinement keeps paragraph boundaries in a multiline selection", () => {
  const original = parse("Before.\n\nfirst are bad.\n\nsecond are bad.\n\nAfter.");
  const state = EditorState.create({ doc: original });
  const from = original.child(0).nodeSize + 1;
  const to = original.content.size - original.lastChild!.nodeSize - 1;
  const next = state.apply(refinementTransaction(state, from, to, parse("First is clear.\n\nSecond is clear.")));
  assert.equal(markdown.serialize(next.doc.toJSON()), "Before.\n\nFirst is clear.\n\nSecond is clear.\n\nAfter.");
});
