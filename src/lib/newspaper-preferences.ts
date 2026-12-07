// Newspaper form preferences belong to a workspace and this browser.
const branchKey = (workspaceId: string) => `todai-times-branch:${workspaceId}`;

export function lastNewspaperBranch(workspaceId: string | undefined): string {
  if (!workspaceId) return "main";
  try { return localStorage.getItem(branchKey(workspaceId)) ?? "main"; }
  catch { return "main"; }
}

export function rememberNewspaperBranch(workspaceId: string | undefined, branch: string) {
  if (!workspaceId) return;
  try { localStorage.setItem(branchKey(workspaceId), branch); }
  catch { /* Keep the form usable when browser storage is unavailable. */ }
}
