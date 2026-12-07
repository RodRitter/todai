import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { executionTools } from "../domain/column-agent.ts";
import type { NewspaperRequest, NewsArticle, NewsCommit } from "../domain/newspaper.ts";
const execute = promisify(execFile);
export async function git(root: string, args: string[]) {
  return (await execute("git", args, { cwd: root, encoding: "utf8", timeout: 30000, maxBuffer: 16 * 1024 * 1024 })).stdout;
}
export function parseNewspaperRequest(value: unknown): NewspaperRequest {
  if (!value || typeof value !== "object") throw new Error("Enter generation settings.");
  const v = value as NewspaperRequest;
  const tool = executionTools.find(t => t.value === v.tool);
  if (!tool || typeof v.model !== "string" || !v.model.trim() || v.model.length > 200 || !(tool.efforts as readonly string[]).includes(v.effort)) throw new Error("Choose valid model settings.");
  if (typeof v.branch !== "string" || !v.branch || v.branch.length > 200 || v.branch.startsWith("-") || /[\s~^:?*\[\\]/.test(v.branch)) throw new Error("Enter a branch name on origin.");
  for (const date of [v.startDate, v.endDate]) if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error("Enter valid dates.");
  if (v.startDate > v.endDate) throw new Error("The start date must not follow the end date.");
  if (typeof v.timezone !== "string") throw new Error("Choose a timezone.");
  new Intl.DateTimeFormat("en", { timeZone: v.timezone }).format();
  return { branch: v.branch, startDate: v.startDate, endDate: v.endDate, timezone: v.timezone, tool: tool.value, model: v.model.trim(), effort: v.effort };
}
export function localDate(timestamp: string, timezone: string) {
  const parts = new Intl.DateTimeFormat("en", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(timestamp));
  return ["year", "month", "day"].map(type => parts.find(p => p.type === type)!.value).join("-");
}
export async function readHistory(root: string, request: NewspaperRequest) {
  await git(root, ["check-ref-format", `refs/heads/${request.branch}`]);
  const remoteRef = `refs/remotes/origin/${request.branch}`;
  try {
    await git(root, ["fetch", "--no-tags", "--no-write-fetch-head", "origin", `+refs/heads/${request.branch}:${remoteRef}`]);
  } catch {
    throw new Error(`Cannot fetch branch "${request.branch}" from origin. Check the branch name, remote access, and network connection.`);
  }
  const head = (await git(root, ["rev-parse", "--verify", `${remoteRef}^{commit}`])).trim();
  if ((await git(root, ["rev-parse", "--is-shallow-repository"])).trim() === "true") throw new Error("The repository history is shallow. Complete the local history before generation.");
  const raw = await git(root, ["log", head, "--format=%H%x00%cI%x00%an%x00%s"]);
  const commits: NewsCommit[] = raw.trim().split("\n").filter(Boolean).map(line => { const [id, timestamp, author, ...subject] = line.split("\0"); return { id, timestamp, author, subject: subject.join("\0") }; }).filter(c => { const date = localDate(c.timestamp, request.timezone); return date >= request.startDate && date <= request.endDate; });
  return { head, commits };
}
export function parseArticles(raw: string, commits: NewsCommit[]): NewsArticle[] {
  const value = JSON.parse(raw);
  if (!Array.isArray(value.articles) || value.articles.length > 200) throw new Error("The model returned an invalid edition.");
  const ids = new Set(commits.map(c => c.id));
  for (const a of value.articles) {
    if (!a || !["major", "minor"].includes(a.prominence) || !["headline", "category", "body"].every(k => typeof a[k] === "string" && a[k].trim() && a[k].length <= (k === "body" ? 20000 : 300)) || !Array.isArray(a.commits) || !a.commits.length || !a.commits.every((id: unknown) => typeof id === "string" && ids.has(id))) throw new Error("The model returned an article without valid evidence.");
  }
  if (commits.length && !value.articles.length) throw new Error("The model returned no articles for the selected changes.");
  return value.articles;
}
