"use client";

import { useSyncExternalStore } from "react";

const key = "todai-editor-refine-text";
const event = "todai:editor-features";
function snapshot() {
  try { return localStorage.getItem(key) === "true"; } catch { return false; }
}
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(event, listener);
  return () => { window.removeEventListener("storage", listener); window.removeEventListener(event, listener); };
}
export function useRefineTextEnabled() {
  return useSyncExternalStore(subscribe, snapshot, () => false);
}
export function setRefineTextEnabled(enabled: boolean) {
  localStorage.setItem(key, String(enabled));
  window.dispatchEvent(new Event(event));
}
