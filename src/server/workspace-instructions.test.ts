import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listAgentFiles, readInstructions, saveInstructions } from "./workspace-instructions.ts";

test("workspace instructions can be read and edited without changing another workspace", () => {
  const root = mkdtempSync(join(tmpdir(), "instructions-"));
  const other = mkdtempSync(join(tmpdir(), "instructions-"));
  try {
    const missing = readInstructions(root);
    assert.equal(missing.exists, false);
    assert.deepEqual(listAgentFiles(root), []);
    assert.throws(() => saveInstructions(root, { ...missing, content: "" }), /no longer exists/);
    writeFileSync(join(root, "AGENTS.md"), "");
    const created = readInstructions(root);
    assert.equal(created.exists, true);
    const saved = saveInstructions(root, { ...created, content: "# Rules\n\nUse tests.\n" });
    assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), saved.content);
    assert.equal(readInstructions(other).exists, false);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(other, { recursive: true, force: true }); }
});

test("stale revisions, changed workspace paths, and symlinks cannot overwrite files", () => {
  const root = mkdtempSync(join(tmpdir(), "instructions-"));
  try {
    const missing = readInstructions(root);
    writeFileSync(join(root, "AGENTS.md"), "External changes");
    assert.throws(() => saveInstructions(root, { ...missing, content: "Overwrite" }), /changed/);
    const current = readInstructions(root);
    assert.throws(() => saveInstructions(root, { ...current, path: "/another/AGENTS.md" }), /changed/);
    writeFileSync(join(root, "AGENTS.md"), "New changes");
    assert.throws(() => saveInstructions(root, { ...current, content: "Overwrite" }), /changed/);
    assert.equal(readInstructions(root).content, "New changes");
    rmSync(join(root, "AGENTS.md"));
    writeFileSync(join(root, "target.md"), "Keep");
    symlinkSync(join(root, "target.md"), join(root, "AGENTS.md"));
    assert.throws(() => readInstructions(root), /regular text file/);
    assert.throws(() => saveInstructions(root, missing), /regular text file/);
    assert.equal(readFileSync(join(root, "target.md"), "utf8"), "Keep");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("common agent files remain separate and unsupported paths are rejected", () => {
  const root = mkdtempSync(join(tmpdir(), "instructions-"));
  try {
    for (const name of ["AGENTS.md", "DESIGN.md", "CLAUDE.md", "GEMINI.md"] as const) {
      writeFileSync(join(root, name), `# ${name}\n`);
    }
    for (const name of ["AGENTS.md", "DESIGN.md", "CLAUDE.md", "GEMINI.md"] as const) {
      assert.equal(readInstructions(root, name).content, `# ${name}\n`);
    }
    assert.deepEqual(listAgentFiles(root), ["AGENTS.md", "DESIGN.md", "CLAUDE.md", "GEMINI.md"]);
    rmSync(join(root, "DESIGN.md"));
    assert.deepEqual(listAgentFiles(root), ["AGENTS.md", "CLAUDE.md", "GEMINI.md"]);
    // Untrusted API inputs must never become arbitrary filesystem paths.
    assert.throws(() => readInstructions(root, "../secret" as "AGENTS.md"), /supported agent file/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("loading and saving source preserves Nx comments exactly", () => {
  const root = mkdtempSync(join(tmpdir(), "instructions-"));
  const content = "<!-- nx configuration start-->\n<!-- Leave the start & end comments to automatically receive updates. -->\n\n# Rules\n\n<!-- nx configuration end-->\n";
  try {
    writeFileSync(join(root, "AGENTS.md"), content);
    const loaded = readInstructions(root);
    assert.equal(loaded.content, content);
    const updated = content.replace("# Rules", "# Workspace rules");
    saveInstructions(root, { ...loaded, content: updated });
    assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), updated);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
