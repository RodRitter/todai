import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

// Run the real hook and focus guard with deterministic observer and frame delivery.
function fixture(followChanges = true) {
  const frames = new Map<number, () => void>();
  const effects: (() => void | (() => void))[] = [];
  const refs: { current: unknown }[] = [];
  let nextFrame = 0;
  let resize = () => {};
  let mutate: (records: unknown[]) => void = () => {};
  class Element {
    readonly tag: string;
    constructor(tag: string) { this.tag = tag; }
    closest(selector: string) {
      return selector.split(",").some(part => part.trim() === this.tag) ? this : null;
    }
  }
  let insideViewport = true;
  const document = Object.assign(new EventTarget(), { activeElement: null as Element | null });
  const viewport = { ownerDocument: document, dataset: {}, contains: (element: unknown) => element === document.activeElement && insideViewport, clientHeight: 400, scrollTop: 180, scrollHeight: 1600, behavior: "", scrollTo({ top, behavior }: { top: number; behavior: string }) { this.scrollTop = top; this.behavior = behavior; } };
  const react = { useRef: () => { const ref = { current: null }; refs.push(ref); return ref; }, useEffect: (effect: () => void) => effects.push(effect), useLayoutEffect: (effect: () => void) => effects.push(effect) };
  const globals = {
    Element, window: { matchMedia: () => ({ matches: false }) },
    requestAnimationFrame: (callback: () => void) => { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    ResizeObserver: class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} },
    MutationObserver: class { constructor(callback: typeof mutate) { mutate = callback; } observe() {} disconnect() {} },
  };
  function load(path: string, dependencies: Record<string, unknown>) {
    const exports: Record<string, (...args: unknown[]) => unknown> = {};
    const code = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    vm.runInNewContext(code, { ...globals, exports, require: (name: string) => dependencies[name] ?? {} });
    return exports;
  }
  const message = load("src/components/ui/message.tsx", { react });
  const hook = load("src/components/conversation/use-bottom-scroll.ts", { react, "@/components/ui/message": message });
  hook.useBottomScroll(true, followChanges);
  refs[0].current = viewport;
  refs[1].current = new Element("div");
  const cleanup = effects[0]();
  const frame = () => { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); };
  frame();
  viewport.scrollTop = 180;
  return { viewport, document, frame, resize: () => resize(), typing: () => mutate([{ target: new Element("textarea") }]), focus: (inside = true) => { insideViewport = inside; document.activeElement = new Element("textarea"); }, cleanup };
}

test("typing and field growth preserve the viewport while a feedback answer has focus", () => {
  const f = fixture();
  try {
    f.focus();
    f.typing(); f.frame();
    assert.equal(f.viewport.scrollTop, 180, "typing must not scroll to the bottom");
    f.resize(); f.frame();
    assert.equal(f.viewport.scrollTop, 180, "answer field growth must not scroll to the bottom");
    f.document.activeElement = null;
    f.typing(); f.frame();
    assert.equal(f.viewport.scrollTop, 1600, "new content still follows when no answer has focus");
  } finally { f.cleanup?.(); }
});

test("expanding the comment composer follows the bottom while the composer has focus", () => {
  const f = fixture();
  try {
    f.focus(false);
    f.resize(); f.frame();
    assert.equal(f.viewport.scrollTop, 1600, "composer expansion must keep the latest activity above the input");
  } finally { f.cleanup?.(); }
});

test("activity opens at the bottom without animated scrolling", () => {
  const f = fixture(false);
  try { assert.equal(f.viewport.behavior, "instant"); }
  finally { f.cleanup?.(); }
});

test("activity updates and thread expansion do not pull the viewport to the bottom", () => {
  const f = fixture(false);
  try {
    f.typing(); f.frame();
    assert.equal(f.viewport.scrollTop, 180);
    f.resize(); f.frame();
    assert.equal(f.viewport.scrollTop, 180);
  } finally { f.cleanup?.(); }
});

test("activity composer expansion keeps the bottom visible only when already there", () => {
  const f = fixture(false);
  try {
    f.viewport.scrollTop = 1200;
    f.viewport.clientHeight = 300;
    f.resize(); f.frame();
    assert.equal(f.viewport.scrollTop, 1600);
    f.viewport.scrollTop = 180;
    f.viewport.clientHeight = 200;
    f.resize(); f.frame();
    assert.equal(f.viewport.scrollTop, 180);
  } finally { f.cleanup?.(); }
});

test("message attention scrolls only enough to reveal the reply", () => {
  let effect: (() => void) | undefined;
  let options: ScrollIntoViewOptions | undefined;
  const node = {
    ownerDocument: { activeElement: null },
    scrollIntoView: (value: ScrollIntoViewOptions) => { options = value; },
  };
  const exports: { Message?: (props: { attention: boolean }) => unknown } = {};
  const code = ts.transpileModule(readFileSync("src/components/ui/message.tsx", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (name: string) => ({
      react: { useRef: () => ({ current: node }), useEffect: (callback: () => void) => { effect = callback; } },
      "react/jsx-runtime": { jsx: () => null },
      "@/lib/utils": { cn: () => "" },
    })[name] ?? {},
    window: { matchMedia: () => ({ matches: false }) },
    requestAnimationFrame: (callback: () => void) => callback(),
  });
  exports.Message!({ attention: true });
  effect!();
  assert.equal(options?.block, "nearest");
});
