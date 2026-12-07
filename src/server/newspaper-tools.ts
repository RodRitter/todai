import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import type { NewsCommit } from "../domain/newspaper.ts";
import { git } from "./newspaper-history.ts";
export async function openNewspaperTools(root: string, commits: NewsCommit[], signal: AbortSignal) {
  const token = randomBytes(32).toString("hex");
  const server = createServer(async (req, res) => {
    if (req.url !== "/mcp" || req.method !== "POST" || req.headers.origin || req.headers.authorization !== `Bearer ${token}` || signal.aborted) { res.writeHead(403).end(); return; }
    try {
      let body = "";
      for await (const chunk of req) { body += chunk; if (body.length > 65536) { res.writeHead(413).end(); return; } }
      const m = JSON.parse(body);
      if (m.id === undefined) { res.writeHead(202).end(); return; }
      let result;
      if (m.method === "initialize") result = { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "todai-newspaper", version: "1.0.0" } };
      else if (m.method === "ping") result = {};
      else if (m.method === "tools/list") result = { tools: [
        { name: "list_commits", description: "Read selected commit evidence. Follow nextOffset.", inputSchema: { type: "object", properties: { offset: { type: "integer" } }, additionalProperties: false } },
        { name: "read_commit", description: "Read a selected commit patch. Follow nextOffset.", inputSchema: { type: "object", properties: { id: { type: "string" }, offset: { type: "integer" } }, required: ["id"], additionalProperties: false } },
      ] };
      else if (m.method === "tools/call") {
        try {
          const args = m.params.arguments ?? {}, offset = args.offset ?? 0;
          if (!Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid offset.");
          let value;
          if (m.params.name === "list_commits") value = { commits: commits.slice(offset, offset + 100), nextOffset: offset + 100 < commits.length ? offset + 100 : null };
          else if (m.params.name === "read_commit" && commits.some(c => c.id === args.id)) {
            const patch = await git(root, ["show", "--format=fuller", "--stat", "--patch", "--no-ext-diff", "--no-textconv", args.id, "--"]);
            value = { patch: patch.slice(offset, offset + 30000), nextOffset: offset + 30000 < patch.length ? offset + 30000 : null };
          } else throw new Error("Unknown tool or commit.");
          result = { content: [{ type: "text", text: JSON.stringify(value) }] };
        } catch (error) { result = { isError: true, content: [{ type: "text", text: String(error) }] }; }
      } else throw new Error("Unknown method.");
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id: m.id, result }));
    } catch { res.writeHead(400).end(); }
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const close = () => { signal.removeEventListener("abort", close); server.close(); server.closeAllConnections(); };
  signal.addEventListener("abort", close, { once: true });
  return { connection: { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`, token }, close };
}
