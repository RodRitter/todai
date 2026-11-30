import { Slice, type Node } from "@tiptap/pm/model";
import { TextSelection, type EditorState } from "@tiptap/pm/state";
import { closeHistory } from "@tiptap/pm/history";

// Open the replacement's block edges so a partial sentence stays in its paragraph.
export function refinementTransaction(state: EditorState, from: number, to: number, replacement: Node) {
  const transaction = closeHistory(state.tr).replaceRange(from, to, Slice.maxOpen(replacement.content));
  transaction.setSelection(TextSelection.near(transaction.doc.resolve(transaction.mapping.map(to))));
  return transaction.scrollIntoView();
}
