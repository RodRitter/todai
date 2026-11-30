// Board preferences belong to a workspace and remain local to this browser.
const storageKey = (workspaceId: string) => `todai-board:${workspaceId}`;

export function rememberBoard(workspaceId: string, boardId: string) {
  try { localStorage.setItem(storageKey(workspaceId), boardId); } catch { /* Storage can be unavailable. */ }
}

export function lastOpenedBoard<T extends { id: string }>(workspaceId: string, boards: T[]): T | undefined {
  let saved: string | null = null;
  try { saved = localStorage.getItem(storageKey(workspaceId)); } catch { /* Use the first available board. */ }
  return boards.find((board) => board.id === saved) ?? boards[0];
}
