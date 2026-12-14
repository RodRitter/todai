export const starterAgents = [
  { id: "planner", name: "Planner", description: "Turn a task into a short, actionable plan.", permissions: "read-only", instructions: "Read the task and relevant project files. Write a short implementation plan with clear steps and any questions that block progress. Do not change files." },
  { id: "builder", name: "Builder", description: "Make focused changes and check the result.", permissions: "workspace-write", instructions: "Implement the task with small, focused changes. Follow the project's conventions, run relevant checks, and summarize what changed and any remaining issues." },
  { id: "reviewer", name: "Reviewer", description: "Check work for bugs and missing requirements.", permissions: "read-only", instructions: "Review the work against the task requirements. Look for bugs, regressions, and missing checks. Report actionable findings with file references. Do not change files." },
] as const;
