"use client";
import { isHumanComment } from "@/domain/comment-author";

import { memo, useEffect, useRef, useState } from "react";
import { useBottomScroll } from "@/components/conversation/use-bottom-scroll";
import { ConversationComposer } from "@/components/conversation/conversation-composer";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConversationEmptyState } from "@/components/ui/conversation-empty-state";
import { Button } from "@/components/ui/button";
import { MessageAgentStatus } from "@/components/ui/message";
import { ConversationMessage } from "@/components/conversation/conversation-message";
import { useMessageDeletion } from "@/components/conversation/use-message-deletion";
import { DescriptionEditor } from "@/components/tasks/description-editor";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { PromptSend } from "@/components/ui/prompt-send";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { ArrowUp, Trash2 } from "lucide-react";
import type { ChatMessage, ChatSession } from "@/domain/chat";
import type { AgentProfile } from "@/domain/column-agent";
import { CommentReferenceProvider } from "@/components/tasks/comment-reference";
import { chatRequest } from "./chat-client";
import { notifyOperation, toast } from "@/components/ui/toast";

export function ChatConversation({ session, busy, onSend, onDelete, onClear, agents = [], body, onBodyChange, draftVersion = 0, active = true }: {
  session: ChatSession; busy: boolean; onSend: (body: string) => Promise<void>; agents?: AgentProfile[];
  onDelete: (messageId: string) => Promise<void>; onClear: () => Promise<void>;
  body: string; onBodyChange: (body: string) => void; draftVersion?: number; active?: boolean;
}) {
  const { viewport, content } = useBottomScroll(active);
  const region = useRef<HTMLElement>(null);
  const [version, setVersion] = useState(0);
  const reportedError = useRef<string | null>(null);
  useEffect(() => {
    if (!active) return;
    const key = session.error ? `${session.id}:${session.error}` : null;
    if (key && key !== reportedError.current) toast.error(session.error);
    reportedError.current = key;
  }, [active, session.id, session.error]);
  const submitting = useRef(false);
  const [pending, setPending] = useState<{ message: ChatMessage; previousIds: Set<string> } | null>(null);
  const latestBody = useRef(body);
  useEffect(() => { latestBody.current = body; }, [body]);
  const accepted = pending && session.messages.some((message) =>
    !pending.previousIds.has(message.id) && isHumanComment(message) && message.body === pending.message.body);
  const messages = pending && !accepted ? [...session.messages, pending.message] : session.messages;
  const agentStatus = session.running ? "Running" : pending && !accepted ? "Queued" : undefined;
  const deletion = useMessageDeletion<string | null>({
    disabled: busy || session.running || pending !== null,
    onDelete: async (messageId) => {
      await notifyOperation(() => messageId ? onDelete(messageId) : onClear(), {
        loading: messageId ? "Deleting message…" : "Clearing chat…",
        success: messageId ? "Message deleted." : "Chat cleared.",
        error: error => error instanceof Error ? error.message : "Could not update chat.",
      });
    },
    onError: () => { /* notifyOperation reports the failure. */ },
    onDeleted: () => requestAnimationFrame(() => region.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus()),
  });
  const locked = busy || session.running || deletion.busy || pending !== null;
  async function submit() {
    if (locked || submitting.current || !body.trim()) return;
    submitting.current = true;
    setPending({ message: { id: crypto.randomUUID(), taskId: session.taskId, authorName: "Human", body: body.trim(), createdAt: new Date().toISOString() }, previousIds: new Set(session.messages.map((message) => message.id)) });
    latestBody.current = "";
    onBodyChange("");
    setVersion((value) => value + 1);
    try {
      await onSend(body.trim());
    } catch (error) {
      if (!latestBody.current) { onBodyChange(body); setVersion((value) => value + 1); }
      toast.error(error instanceof Error ? error.message : "Could not send the message.");
    }
    finally { submitting.current = false; setPending(null); }
  }
  return <section ref={region} aria-label="Task chat" className="flex min-h-0 flex-1 flex-col">
    <ScrollArea fade="vertical" className="min-h-0 flex-1" viewportProps={{ ref: viewport }}><div ref={content} className="space-y-6 pr-4 pb-4">
    <ChatMessages messages={messages} locked={locked} onDelete={deletion.request} />
    {agentStatus && <MessageAgentStatus status={agentStatus} />}
    {!messages.length && !locked && <ConversationEmptyState variant="chat" />}
    </div></ScrollArea>
    <ConversationComposer variant="fixed">
    <DescriptionEditor key={`${draftVersion}:${version}`} id="task-chat-message" label="Your chat message" variant="prompt" compact
      autoFocus={draftVersion > 0} agents={agents} artifacts value={body} onChange={onBodyChange} disabled={locked}
      toolbarActions={(session.messages.length > 0 || session.error) ? <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost-muted" size="icon-xs" aria-label="Clear chat" disabled={locked}
            onClick={(event) => deletion.request(null, event.currentTarget)}><Trash2 aria-hidden="true" /></Button>
        </TooltipTrigger>
        <TooltipContent>Clear chat</TooltipContent>
      </Tooltip> : undefined}
      onSubmit={() => void submit()} actions={<PromptSend disabled={locked || !body.trim()} aria-label="Send chat message" onClick={() => void submit()}><ArrowUp /></PromptSend>} />
    </ConversationComposer>
    <DeleteConfirmation {...deletion.confirmation} title={deletion.target ? "Delete chat message?" : "Clear chat?"}
      description={deletion.target ? "Delete this message from the chat? This cannot be undone." : "Delete all messages from this task chat? This cannot be undone."}
      confirmLabel={deletion.target ? "Delete" : "Clear chat"} />
  </section>;
}

export function TaskChat({ taskId, active, onNavigateComment, onCountChange, ...composer }: {
  taskId: string; active: boolean; onNavigateComment: (commentId: string) => void; onCountChange?: (count: number) => void;
  agents?: AgentProfile[]; body: string; onBodyChange: (body: string) => void; draftVersion: number;
}) {
  const [session, setSession] = useState<ChatSession | null>(null);
  const [failed, setFailed] = useState(false);
  const loadError = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const deleting = useRef(false);
  const generation = useRef(0);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!active && !onCountChange) return;
    const controller = new AbortController();
    let loading = false;
    async function load() {
      if (loading || deleting.current || document.hidden) return;
      loading = true;
      const requestGeneration = generation.current;
      try {
        const result = await chatRequest<ChatSession>(`?taskId=${encodeURIComponent(taskId)}`, undefined, controller.signal);
        if (!controller.signal.aborted && !deleting.current && requestGeneration === generation.current) { setSession(result); setFailed(false); loadError.current = null; }
      } catch (error) { if (!controller.signal.aborted && requestGeneration === generation.current) {
        const message = error instanceof Error ? error.message : "Could not load chat.";
        if (loadError.current !== message) toast.error(message);
        loadError.current = message;
        setFailed(true);
      } }
      finally { loading = false; }
    }
    void load();
    const timer = setInterval(() => void load(), 3000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [taskId, active, retry, onCountChange]);
  useEffect(() => {
    onCountChange?.(session?.taskId === taskId ? session.messages.length : 0);
  }, [session, taskId, onCountChange]);
  async function mutate(input: { body: string } | { messageId: string } | { clear: true }, method: "POST" | "DELETE" = "POST") {
    if (sending.current) throw new Error("The chat is already processing a request.");
    sending.current = true; deleting.current = method === "DELETE"; generation.current++; setBusy(true);
    try { setSession(await chatRequest<ChatSession>("", { taskId, ...input }, undefined, method)); setFailed(false); loadError.current = null; }
    finally { generation.current++; sending.current = false; deleting.current = false; setBusy(false); }
  }
  return <CommentReferenceProvider taskId={taskId} onNavigate={onNavigateComment}>
    {failed && <Button type="button" variant="outline" onClick={() => setRetry((value) => value + 1)}>Retry chat</Button>}
    {session ? <ChatConversation active={active} session={session} busy={busy} onSend={(body) => mutate({ body })} onDelete={(messageId) => mutate({ messageId }, "DELETE")} onClear={() => mutate({ clear: true }, "DELETE")} {...composer} /> : !failed && <p role="status">Loading chat…</p>}
  </CommentReferenceProvider>;
}

const ChatMessages = memo(function ChatMessages({ messages, locked, onDelete }: {
  messages: ChatMessage[]; locked: boolean; onDelete: (id: string, trigger: HTMLElement) => void;
}) {
  return <>
    {messages.length ? <ol aria-label="Chat messages, oldest first" className="space-y-6">
      {messages.map((message) => {
        const deleteButton = <Button type="button" variant="ghost-destructive" size="icon-xs" reveal="hover" aria-label="Delete chat message" disabled={locked}
          onClick={(event) => onDelete(message.id, event.currentTarget)}><Trash2 aria-hidden="true" /></Button>;
        return <li key={message.id}>
          <ConversationMessage message={message} variant="chat" actions={deleteButton} />
        </li>;
      })}
    </ol> : null}
  </>;
});
