import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { ArtifactStore } from "./artifact-store.ts";
import { TaskStore } from "./task-store.ts";
import { generateImageArtifact, readGeneratedImage, validateImageRequest } from "./image-generation.ts";

const request = { title: "Settings mockup", prompt: "A settings page with a blue Save button." };
const image = () => sharp({ create: { width: 4, height: 4, channels: 3, background: "blue" } }).png().toBuffer();

test("generated image import is restricted to one PNG in the current Codex thread", async () => {
  const directory = mkdtempSync(join(tmpdir(), "todai-images-test-"));
  try {
    mkdirSync(join(directory, "thread"));
    const bytes = await image();
    writeFileSync(join(directory, "thread", "image.png"), bytes);
    assert.deepEqual(await readGeneratedImage(directory, "thread"), bytes);
    await assert.rejects(readGeneratedImage(directory, "../thread"), /invalid image session/);
    symlinkSync(join(directory, "thread"), join(directory, "linked"));
    await assert.rejects(readGeneratedImage(directory, "linked"), /symbolic link/);
    writeFileSync(join(directory, "thread", "second.png"), bytes);
    await assert.rejects(readGeneratedImage(directory, "thread"), /exactly one/);
    rmSync(join(directory, "thread", "second.png"));
    writeFileSync(join(directory, "thread", "image.png"), "Not an image");
    await assert.rejects(readGeneratedImage(directory, "thread"));
    rmSync(join(directory, "thread", "image.png"));
    symlinkSync(join(directory, "outside.png"), join(directory, "thread", "image.png"));
    await assert.rejects(readGeneratedImage(directory, "thread"), /exactly one/);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test("generation saves an artifact only while the run remains active", async () => {
  const directory = mkdtempSync(join(tmpdir(), "todai-image-publish-"));
  const store = new TaskStore(join(directory, "test.sqlite"));
  const library = new ArtifactStore(store.databasePath, store.workspaceId);
  try {
    const bytes = await image();
    const artifact = await generateImageArtifact(request, library, "Designer", new AbortController().signal, () => {}, async () => bytes);
    assert.equal(artifact.creator, "Designer");
    assert.equal(artifact.mediaType, "image/png");
    assert.deepEqual(library.download(artifact.id).bytes, bytes);
    let active = true;
    await assert.rejects(generateImageArtifact(request, library, "Designer", new AbortController().signal, () => { if (!active) throw new Error("Expired"); }, async () => { active = false; return bytes; }), /Expired/);
    const controller = new AbortController();
    await assert.rejects(generateImageArtifact(request, library, "Designer", controller.signal, () => {}, async () => { controller.abort(); return bytes; }));
    await assert.rejects(generateImageArtifact(request, library, "Designer", new AbortController().signal, () => {}, async () => { throw new Error("Usage limit reached"); }), /Usage limit/);
    assert.equal(library.list().length, 1);
    assert.throws(() => validateImageRequest({ ...request, prompt: " " }), /prompt/);
    assert.throws(() => validateImageRequest({ ...request, title: "x".repeat(301) }), /title/);
  } finally { library.close(); store.close(); rmSync(directory, { recursive: true, force: true }); }
});
