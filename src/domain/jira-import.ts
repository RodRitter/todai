export type JiraTicketDraft = { title: string; description: string };
export class JiraImportValidationError extends Error {}
export function jiraTicketUrl(value: unknown): string {
  if (typeof value !== "string") throw new JiraImportValidationError("Enter a Jira ticket URL.");
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new JiraImportValidationError("Enter a full Jira ticket URL, such as https://team.atlassian.net/browse/PROJ-123."); }
  if (url.protocol !== "https:" || url.username || url.password || !/\/browse\/[A-Z][A-Z0-9_]*-\d+\/?$/i.test(url.pathname))
    throw new JiraImportValidationError("Use an HTTPS Jira ticket URL ending in /browse/PROJ-123, without credentials.");
  url.search = ""; url.hash = "";
  return url.toString();
}
export function parseJiraDraft(output: string, source: string): JiraTicketDraft {
  let value;
  try { value = JSON.parse(output.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")); }
  catch { throw new Error("The agent did not return ticket details. Check browser access and retry."); }
  if (typeof value?.error === "string" && value.error.trim()) throw new Error(value.error.slice(0, 1000));
  if (typeof value?.title !== "string" || !value.title.trim() || value.title.length > 500 || typeof value.description !== "string" || !value.description.trim() || value.description.length > 100000)
    throw new Error("The agent returned incomplete ticket details. Nothing was imported.");
  return { title: value.title.trim(), description: `Source: [Jira ticket](${source})\n\n${value.description.trim()}` };
}
export { jiraImportPrompt } from "../templates/prompts/jira-import.ts";
