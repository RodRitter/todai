import assert from "node:assert/strict";
import { test } from "node:test";
import { lastOpenedBoard, rememberBoard } from "../src/lib/board-selection.ts";

test("workspace board preferences survive switching and fall back after deletion", () => {
  const values = new Map<string, string>();
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } });
  try {
    const boards = [{ id: "first" }, { id: "second" }];
    assert.equal(lastOpenedBoard("one", boards)?.id, "first");
    rememberBoard("one", "second");
    rememberBoard("two", "first");
    assert.equal(lastOpenedBoard("one", boards)?.id, "second");
    assert.equal(lastOpenedBoard("two", boards)?.id, "first");
    assert.equal(lastOpenedBoard("one", [boards[0]])?.id, "first");
    assert.equal(lastOpenedBoard("one", []), undefined);
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("unavailable browser storage does not prevent board navigation", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, get: () => { throw new Error("Blocked"); } });
  try {
    assert.doesNotThrow(() => rememberBoard("workspace", "board"));
    assert.equal(lastOpenedBoard("workspace", [{ id: "first" }])?.id, "first");
  } finally {
    if (previous) Object.defineProperty(globalThis, "localStorage", previous);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});
