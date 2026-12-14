import { notFound } from "next/navigation";
import { InstructionsPage } from "@/components/instructions/instructions-page";
import { agentFileNames, type AgentFileName } from "@/domain/workspace-instructions";

export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!agentFileNames.includes(name as AgentFileName)) notFound();
  return <InstructionsPage key={name} name={name as AgentFileName} />;
}
