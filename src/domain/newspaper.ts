import type { ChatModel } from "./workspace-chat.ts";
export type NewspaperRequest = ChatModel & { branch: string; startDate: string; endDate: string; timezone: string };
export type NewsCommit = { id: string; subject: string; timestamp: string; author?: string };
export type NewsArticle = { headline: string; prominence: "major" | "minor"; category: string; body: string; commits: string[] };
export type NewspaperEdition = NewspaperRequest & { generatedAt: string; head: string; articles: NewsArticle[]; commits: NewsCommit[] };
export type NewspaperState = { edition: NewspaperEdition | null; running: boolean; error: string | null; jobId: string | null };

// Git author names are evidence for attribution, not a verified identity.
export function articleAuthors(article: NewsArticle, commits: NewsCommit[]): string[] {
  const sources = new Set(article.commits);
  return [...new Set(commits.filter(commit => sources.has(commit.id)).map(commit => commit.author?.trim()).filter((name): name is string => !!name))];
}
