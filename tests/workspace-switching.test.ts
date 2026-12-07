import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

type Element = { component: string; props: Record<string, unknown> };
async function switchWorkspace(path: string) {
  let destination = "";
  const exports: { WorkspaceSwitcher?: (props: object) => Element } = {};
  const source = readFileSync(new URL("../src/components/workspace-selection.tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } });
  runInNewContext(outputText, {
    exports, URL, URLSearchParams,
    window: { location: { href: `https://todai.test${path}?workspace=old&board=old-board&task=old-task#old`, assign: (url: string) => { destination = url; } } },
    fetch: async () => ({ ok: true, json: async () => [{ id: "new-board" }] }),
    require: (name: string) => {
      if (name === "react") return { createContext: () => ({}), useId: () => "workspace", useContext: () => ({ workspace: { id: "old" }, workspaces: [] }), useState: () => [false, () => {}] };
      if (name === "react/jsx-runtime") return { jsx: (component: string, props: Element["props"]) => ({ component, props }), jsxs: (component: string, props: Element["props"]) => ({ component, props }) };
      if (name === "@/lib/board-selection") return { lastOpenedBoard: (_id: string, boards: unknown[]) => boards[0] };
      if (name === "@/components/ui/toast") return { notifyOperation: (operation: () => unknown) => operation() };
      if (name === "@/components/ui/select") return { Select: "Select" };
      return {};
    },
  });
  const root = exports.WorkspaceSwitcher!({});
  const select = (root.props.children as Element[]).find(child => child.component === "Select")!;
  await (select.props.onValueChange as (id: string) => Promise<void>)("new-workspace");
  return new URL(destination);
}

for (const path of ["/", "/dev-journal", "/chat", "/agents", "/skills", "/artifacts", "/memory", "/settings"]) {
  test(`workspace switching preserves ${path} and clears old workspace references`, async () => {
    const destination = await switchWorkspace(path);
    assert.equal(destination.pathname, path);
    assert.equal(destination.search, "?workspace=new-workspace&board=new-board");
    assert.equal(destination.hash, "");
  });
}
test("workspace switching leaves a task detail from the old workspace", async () => {
  assert.equal((await switchWorkspace("/tasks/old-task")).pathname, "/");
});
