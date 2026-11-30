export type LocalSkill = {
  id: string;
  path: string;
  content: string;
  revision: string;
};

export type SkillsSnapshot = { directory: string; skills: LocalSkill[] };
export type SkillScope = "workspace" | "todai" | "root" | "root-codex";


export function isRootSkillScope(scope: SkillScope): scope is "root" | "root-codex" {
  return scope === "root" || scope === "root-codex";
}

export const skillScopeLabels: Record<SkillScope, string> = {
  workspace: "Workspace",
  todai: "Todai",
  root: "Root (.agents)",
  "root-codex": "Root (.codex)",
};
