import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Run the server page functions with navigation and database boundaries replaced.
function page(path: string, reference: unknown) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  const exports: { default?: (props: unknown) => Promise<unknown> } = {};
  runInNewContext(outputText, {
    exports, URLSearchParams,
    require: (name: string) => {
      if (name === "next/navigation") return {
        redirect: (url: string) => { throw new Error(`redirect:${url}`); },
        notFound: () => { throw new Error("not-found"); },
      };
      if (name === "@/server/database") return { resolveTaskReference: () => reference };
      if (name === "react/jsx-runtime") return { jsx: (component: unknown, props: unknown) => ({ component, props }) };
      return { TaskReferenceView: "reference", PersistentWorkspace: "board" };
    },
  });
  return exports.default!;
}

const reference = { workspace: { id: "other workspace", name: "Other" }, task: { id: "task/one", boardId: "other board" } };
const target = "/?workspace=other+workspace&board=other+board&task=task%2Fone";

test("user task URLs redirect to their owning workspace and board", async () => {
  const route = page("../src/app/tasks/[id]/page.tsx", reference);
  await assert.rejects(route({ params: Promise.resolve({ id: reference.task.id }) }), { message: `redirect:${target}` });
});

test("archived tasks remain readable and missing tasks return not found", async () => {
  const route = page("../src/app/tasks/[id]/page.tsx", { ...reference, task: { ...reference.task, archivedAt: "2026-11-30" } });
  const result = await route({ params: Promise.resolve({ id: reference.task.id }) }) as { component: string };
  assert.equal(result.component, "reference");
  await assert.rejects(page("../src/app/tasks/[id]/page.tsx", null)({ params: Promise.resolve({ id: "missing" }) }), { message: "not-found" });
});

test("old task links correct absent or incorrect workspace and board without a redirect loop", async () => {
  const route = page("../src/app/page.tsx", reference);
  for (const query of [{ task: reference.task.id }, { task: reference.task.id, workspace: "wrong", board: "wrong" }]) {
    await assert.rejects(route({ searchParams: Promise.resolve(query) }), { message: `redirect:${target}` });
  }
  const result = await route({ searchParams: Promise.resolve({ task: reference.task.id, workspace: reference.workspace.id, board: reference.task.boardId }) }) as { component: string };
  assert.equal(result.component, "board");
});
