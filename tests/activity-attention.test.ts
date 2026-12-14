import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";
import { isHumanComment } from "../src/domain/comment-author.ts";
import type { TaskComment } from "../src/domain/task.ts";

// Render TaskComments with persistent hook state and inspect message props.
function fixture() {
  const state: unknown[] = [];
  let cursor = 0;
  let changed = false;
  type Node = { type: unknown; props: Record<string, unknown> };
  const jsx = (type: unknown, props: Node["props"]) => ({ type, props });
  const dependencies: Record<string, unknown> = {
    react: {
      useRef: () => ({ current: null }),
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value: unknown) => { state[index] = value; changed = true; }];
      },
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "./use-run-history": { useRunHistory: () => ({ runs: [] }) },
    "@/components/conversation/use-bottom-scroll": { useBottomScroll: () => ({ viewport: {}, content: {} }) },
    "@/domain/comment-author": { isHumanComment },
    "@/domain/activity": { groupActivity: (comments: TaskComment[]) => comments.map(message => ({ message, replies: [] })) },
  };
  const exports = {} as { TaskComments: (props: Record<string, unknown>) => Node };
  const code = ts.transpileModule(readFileSync("src/components/tasks/task-comments.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, { exports, require: (name: string) => dependencies[name] ?? {} });
  return (comments: TaskComment[], active = true) => {
    let tree: Node;
    do {
      cursor = 0;
      changed = false;
      tree = exports.TaskComments({ taskId: "task", comments, active });
    } while (changed);
    const attention = new Set<string>();
    function visit(node: unknown) {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object" || !("props" in node)) return;
      const props = (node as Node).props;
      if (props.attentionId) attention.add(props.attentionId as string);
      visit(props.children);
    }
    visit(tree);
    return [...attention];
  };
}

function comment(id: string, authorRole: "agent" | "human"): TaskComment {
  return { id, taskId: "task", authorRole, authorName: authorRole === "human" ? "Human" : "Builder", body: id, createdAt: id };
}

test("agent comments do not request scrolling, but new human replies do", () => {
  const render = fixture();
  const initial = [comment("1", "agent")];
  assert.deepEqual(render(initial), []);
  const running = [...initial, comment("2", "agent")];
  assert.deepEqual(render(running), []);
  const reply = { ...comment("3", "human"), parentCommentId: "1" };
  assert.deepEqual(render([...running, reply, comment("4", "agent")]), ["3"]);
});

test("progress updates and activity reopening do not request message scrolling", () => {
  const render = fixture();
  const initial = [comment("1", "agent")];
  render(initial);
  assert.deepEqual(render([{ ...initial[0], body: "Updated progress", updatedAt: "2" }]), []);
  render(initial, false);
  const hiddenReply = [...initial, comment("3", "human")];
  assert.deepEqual(render(hiddenReply, false), []);
  assert.deepEqual(render(hiddenReply), []);
});
