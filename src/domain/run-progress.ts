export type RunGoal = {
  id: string;
  title: string;
  status: "pending" | "in_progress" | "complete" | "blocked";
};

export type RunProgress = {
  /** The first attempt in this work sequence. */
  id: string;
  revision: number;
  commentId?: string;
  commentDeleted?: boolean;
  body?: string;
  goals: RunGoal[];
  recoverySummary: string;
  nextAction: string;
  updatedAt?: string;
};

export type ProgressUpdate = {
  revision: number;
  body?: string;
  goals?: RunGoal[];
  recoverySummary?: string;
  nextAction?: string;
};
