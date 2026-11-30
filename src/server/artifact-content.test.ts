import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { TaskStore } from "./task-store.ts";
import { ArtifactStore } from "./artifact-store.ts";
import { attachmentContext, contentSlice, extractContent, MAX_CONTEXT_CHARACTERS, readArtifactContent } from "./artifact-content.ts";
import type { Artifact } from "../domain/artifact.ts";

const artifact: Artifact = { id: "file", workspaceId: "workspace", title: "File", description: "", type: "file", creator: "Human", createdAt: "", updatedAt: "", filename: "file.txt", mediaType: "text/plain", byteSize: 0, archived: false, url: null };

// A minimal stored ZIP avoids requiring an office application to build fixtures.
function zip(entries: Record<string, string>) {
  const chunks: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [filename, text] of Object.entries(entries)) {
    const name = Buffer.from(filename), data = Buffer.from(text);
    let crc = 0xffffffff;
    for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
    crc = (crc ^ 0xffffffff) >>> 0;
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, data);
    const header = Buffer.alloc(46); header.writeUInt32LE(0x02014b50); header.writeUInt16LE(20, 4); header.writeUInt16LE(20, 6); header.writeUInt32LE(crc, 16); header.writeUInt32LE(data.length, 20); header.writeUInt32LE(data.length, 24); header.writeUInt16LE(name.length, 28); header.writeUInt32LE(offset, 42);
    central.push(header, name); offset += local.length + name.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(central.length / 2, 8); end.writeUInt16LE(central.length / 2, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

export function docxFixture() {
  return zip({
    "[Content_Types].xml": '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    "_rels/.rels": '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    "word/document.xml": '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Attachment evidence from DOCX.</w:t></w:r></w:p></w:body></w:document>',
  });
}

export function pdfFixture(text = "Attachment evidence from PDF.") {
  const stream = `BT /F1 12 Tf 40 100 Td (${text}) Tj ET`;
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => { const offset = pdf.length; pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; return offset; });
  const xref = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}

test("extracts DOCX and PDF text in isolated workers with PDF page offsets", async () => {
  const docx = await extractContent({ ...artifact, filename: "file.docx", mediaType: null }, docxFixture());
  assert.equal(docx.status, "ready", docx.message);
  assert.match(docx.text, /Attachment evidence from DOCX/);
  const pdf = await extractContent({ ...artifact, filename: "file.pdf", mediaType: "application/pdf" }, pdfFixture());
  assert.equal(pdf.status, "ready", pdf.message);
  assert.match(pdf.text, /Attachment evidence from PDF/);
  assert.deepEqual(pdf.pages, [{ page: 1, start: 0, end: pdf.text.length }]);
  const blank = await extractContent({ ...artifact, filename: "scan.pdf", mediaType: null }, pdfFixture(""));
  assert.match(blank.message!, /No text/);
});

test("damaged documents, unsupported files, invalid text, and cancellation remain explicit", async () => {
  for (const filename of ["bad.docx", "bad.pdf"]) {
    const result = await extractContent({ ...artifact, filename, mediaType: null }, Buffer.from("broken"));
    assert.equal(result.status, "failed");
  }
  assert.equal((await extractContent({ ...artifact, filename: "file.zip", mediaType: null }, Buffer.from("zip"))).status, "unsupported");
  assert.equal((await extractContent(artifact, Buffer.from([255]))).status, "failed");
  assert.equal((await extractContent({ ...artifact, filename: "fake.png", mediaType: null }, Buffer.from("fake"))).status, "failed");
  await assert.rejects(extractContent(artifact, Buffer.from("text"), AbortSignal.abort()), /abort/i);
  const controller = new AbortController();
  const pending = extractContent({ ...artifact, filename: "file.docx", mediaType: null }, docxFixture(), controller.signal);
  controller.abort();
  await assert.rejects(pending, /abort/i);
});

test("context prioritizes the triggering comment, bounds text, and invalidates cached revisions", async () => {
  const directory = mkdtempSync(join(tmpdir(), "todai-attachment-content-"));
  const path = join(directory, "tasks.sqlite");
  const tasks = new TaskStore(path);
  const library = new ArtifactStore(path, tasks.workspaceId);
  try {
    tasks.save({ id: "task", title: "Task", description: "", status: "To do" });
    const prior = library.create({ type: "text", creator: "Human", title: "Task file", content: "earlier" });
    library.linkTask("task", prior.id);
    const current = library.createAttachment({ type: "file", creator: "Human", title: "Comment file", filename: "comment.txt", bytes: Buffer.from("A".repeat(40_000)) });
    const comment = tasks.postComment("task", "", [], undefined, [{ attachmentId: current.id }]).comments![0];
    const context = await attachmentContext(library, library.forTask("task"), comment.id);
    assert.equal(context[0].artifactId, current.id);
    assert.equal(context[0].text.length, MAX_CONTEXT_CHARACTERS);
    assert.equal(context[0].nextOffset, MAX_CONTEXT_CHARACTERS);
    assert.equal(context[1].status, "deferred");
    const remainder = contentSlice(await readArtifactContent(library, current.id), MAX_CONTEXT_CHARACTERS);
    assert.equal(remainder.text.length, 8000);
    assert.equal(remainder.nextOffset, undefined);
    await readArtifactContent(library, prior.id);
    library.update(prior.id, { type: "text", title: "Changed", creator: "Human", content: "New content" });
    assert.equal((await readArtifactContent(library, prior.id)).text, "New content");
    assert.throws(() => contentSlice({ status: "ready", text: "", truncated: false }, -1), /offset/);
    const other = tasks.createWorkspace("Other", directory);
    const foreign = new ArtifactStore(path, other.id);
    try { await assert.rejects(readArtifactContent(foreign, current.id), /workspace/); }
    finally { foreign.close(); }
  } finally { library.close(); tasks.close(); rmSync(directory, { recursive: true, force: true }); }
});
