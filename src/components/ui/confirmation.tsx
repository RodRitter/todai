import type { ReactNode } from "react";
import { Item, ItemActions, ItemContent } from "./item";

// The shadcn Confirmation composition, with free-text answers for open questions.
export function Confirmation({ state, question, recommendation, children, layout = "default", statusPlacement = "body" }: {
  state: "pending" | "answered" | "cancelled";
  question: ReactNode;
  recommendation?: ReactNode;
  children?: ReactNode;
  statusPlacement?: "body" | "header";
  layout?: "default" | "embedded";
}) {
  const body = <div className="space-y-3">
    {question}
    {recommendation && <div className="space-y-1 text-muted-foreground">
      <p className="text-xs font-medium">Recommendation</p>
      {recommendation}
    </div>}
  </div>;
  return <Item variant="default" size={layout === "embedded" ? "flush" : "sm"} role="group" aria-label="Feedback request">
    <ItemContent>
      {statusPlacement === "body" && <ConfirmationStatus state={state} />}
      <div className="space-y-3">
        {body}
        {children}
      </div>
    </ItemContent>
  </Item>;
}

export function ConfirmationActions({ children }: { children: ReactNode }) {
  return <ItemActions className="flex-wrap justify-end">{children}</ItemActions>;
}

export function ConfirmationStatus({ state }: { state: "pending" | "answered" | "cancelled" }) {
  return (
      <span className="w-fit rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-200">
        {state === "pending" ? "Feedback" : state === "answered" ? "Feedback received" : "Feedback cancelled"}
      </span>
  );
}

export function QuestionnaireField({ id, index, question, recommendation, children }: {
  id: string; index: number; question: ReactNode; recommendation?: ReactNode; children?: ReactNode;
}) {
  return <section className="space-y-2" aria-labelledby={`${id}-question`}>
    <p className="text-xs font-medium text-muted-foreground">Question {index + 1}</p>
    <div id={`${id}-question`} className="text-sm font-medium">{question}</div>
    {recommendation && <div id={`${id}-hint`} className="space-y-1 text-sm text-muted-foreground">
      <p className="text-xs font-medium">Recommendation</p>{recommendation}
    </div>}
    {children}
  </section>;
}
