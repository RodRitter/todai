"use client";
import { CommentRun } from "./comment-run";
import { RunActivity } from "./run-activity";
import { useRunHistory, loadRunHistory } from "./use-run-history";
import type { RunHistoryEntry } from "@/domain/execution";
import { agentMentionPath, mentionedAgentIds } from "@/domain/agent-mentions";
import { isHumanComment } from "@/domain/comment-author";


import { useBottomScroll } from "@/components/conversation/use-bottom-scroll";
import { ConversationComposer } from "@/components/conversation/conversation-composer";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ConversationEmptyState } from "@/components/ui/conversation-empty-state";
import { commentReference } from "@/domain/comment-reference";
import { AttachmentRow } from "@/components/artifacts/attachment-row";
import { AttachmentPicker } from "@/components/artifacts/artifact-upload";
import type { Artifact, AttachmentReference } from "@/domain/artifact";
import { useRef, useState } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { DeleteConfirmation } from "@/components/ui/delete-confirmation";
import { Button } from "@/components/ui/button";
import { ArrowDown, ArrowUp, Copy, MessageCircle, Link, Ellipsis, LoaderCircle, Reply, Trash2, X } from "lucide-react";
import { ConversationMessageBody } from "@/components/conversation/conversation-message";
import { useMessageDeletion } from "@/components/conversation/use-message-deletion";
import { MessageDisclosure, MessageThread, MessageReplyComposer } from "@/components/ui/message";
import { Markdown } from "@/components/ui/markdown";
import { ConfirmationActions, ConfirmationStatus, QuestionnaireField } from "@/components/ui/confirmation";
import { PromptSend } from "@/components/ui/prompt-send";
import { toast } from "@/components/ui/toast";
import { DescriptionEditor } from "./description-editor";
import type { AgentProfile } from "@/domain/column-agent";
import { groupActivity } from "@/domain/activity";
import type { AgentStatus, TaskComment } from "@/domain/task";

const emptyComments: TaskComment[] = [];

export function TaskComments({ taskId, active = true, onChat, onResume, embedded = false, comments = emptyComments, onAnswerFeedback, onPostComment, onDeleteComment, agents = [], agentStatus, loadActivity = loadRunHistory }: {
  taskId?: string;
  onResume?: (runId: string) => Promise<void>;
  loadActivity?: typeof loadRunHistory;
  active?: boolean;
  onChat?: (comment: TaskComment) => void;
  embedded?: boolean;
  comments?: TaskComment[];
  agentStatus?: AgentStatus;
  agents?: AgentProfile[];
  onDeleteComment?: (commentId: string) => Promise<void>;
  onPostComment?: (body: string, attachments?: AttachmentReference[], parentCommentId?: string) => Promise<void>;
  onAnswerFeedback?: (commentId: string, body: string) => Promise<void>;
}) {
  const { runs, error: activityError, retry } = useRunHistory(taskId, active, `${agentStatus}:${comments.length}`, loadActivity);
  const runsById = new Map(runs.map(run => [run.id, run]));
  // The API returns newest attempts first. A resumed attempt keeps its comment.
  const [pendingComments, setPendingComments] = useState<{ taskId?: string; ids: string[] }>({ taskId, ids: [] });
  const pendingIds = new Set(pendingComments.taskId === taskId ? pendingComments.ids : []);
  const nextPendingIds: string[] = [];
  const resolvedProgress = new Set(runs.filter(run => comments.some(comment => !isHumanComment(comment) &&
    (comment.id === run.progressCommentId || (!comment.feedbackStatus && comment.runId === run.id && (run.status === "Running" || run.status === "Queued")))))
    .map(run => run.progressId ?? run.id));
  const commentRuns = new Map<string, RunHistoryEntry>();
  const displayComments = [...comments];
  const placeholders = new Set<string>();
  for (const run of runs) {
    let owner = comments.find(comment => comment.id === run.progressCommentId && !isHumanComment(comment))
      ?? comments.find(comment => comment.runId === run.id && !isHumanComment(comment));
    if (!owner && !resolvedProgress.has(run.progressId ?? run.id) && (run.status === "Running" || run.status === "Queued" || run.canResume || pendingIds.has(run.progressId ?? run.id))) {
      const id = `progress:${run.progressId ?? run.id}`;
      owner = { id, taskId: taskId ?? "", runId: run.id, authorName: run.agentName, authorRole: "agent", body: "", createdAt: run.createdAt,
        parentCommentId: comments.find(comment => comment.id === run.commentId)?.parentCommentId };
      if (!placeholders.has(id)) {
        displayComments.push(owner);
        nextPendingIds.push(run.progressId ?? run.id);
      }
      placeholders.add(id);
    }
    if (owner && !commentRuns.has(owner.id)) commentRuns.set(owner.id, run);
  }
  if (pendingComments.taskId !== taskId || pendingComments.ids.length !== nextPendingIds.length ||
      pendingComments.ids.some((id, index) => id !== nextPendingIds[index])) {
    setPendingComments({ taskId, ids: nextPendingIds });
  }
  const liveRuns = runs.filter(run => run.status === "Running" || run.status === "Queued");
  const latestComment = comments.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  const pendingReplyId = liveRuns.length === 0 && (agentStatus === "Running" || agentStatus === "Queued") &&
    latestComment?.parentCommentId && isHumanComment(latestComment) ? latestComment.id : undefined;
  const { viewport, content } = useBottomScroll(active && embedded, false);
  function scrollComments(edge: "top" | "bottom") {
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
    if (viewport.current) {
      viewport.current.scrollTo({ top: edge === "top" ? 0 : viewport.current.scrollHeight, behavior });
    } else {
      content.current?.scrollIntoView({ block: edge === "top" ? "start" : "end", behavior });
    }
  }
  const [observed, setObserved] = useState({ taskId, comments, active });
  const [attentionId, setAttentionId] = useState<string>();
  if (observed.comments !== comments || observed.taskId !== taskId || observed.active !== active) {
    const previousIds = new Set(observed.comments.map((comment) => comment.id));
    const latest = active && observed.active && observed.taskId === taskId
      ? comments.filter((comment) => isHumanComment(comment) && !previousIds.has(comment.id))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1)
      : undefined;
    setObserved({ taskId, comments, active });
    if (latest || !active || observed.taskId !== taskId) setAttentionId(latest?.id);
  }
  const waitingForActivity = liveRuns.length === 0 && (agentStatus === "Running" || agentStatus === "Queued") && !(onPostComment && pendingReplyId);
  const liveActivity = waitingForActivity ? <RunActivity activity={[]} running={agentStatus === "Running"} queued={agentStatus === "Queued"} active={active} /> : undefined;
  const activity = <div ref={content} className="space-y-6 pt-2 pb-12">
      {!displayComments.length && agentStatus !== "Running" && agentStatus !== "Queued" && <ConversationEmptyState variant="comments" />}
      {displayComments.length ? (
        <ol aria-label="Activity, oldest first" className="space-y-4">
          {groupActivity(displayComments).toReversed().map(({ message: comment, replies }) => (
            <li key={activityKey(comment, commentRuns.get(comment.id), placeholders.has(comment.id))} tabIndex={-1} id={`comment-${comment.id}`} className="group">
              <ActivityMessage active={active} commentRuns={commentRuns} placeholders={placeholders} onResume={onResume} pendingReplyId={pendingReplyId} runsById={runsById} agents={agents} attentionId={attentionId} onChat={onChat} comment={comment} replies={replies} agentStatus={agentStatus} onDeleteComment={onDeleteComment} onAnswerFeedback={onAnswerFeedback} onPostComment={onPostComment} />
            </li>
          ))}
        </ol>
      ) : null}
      {!onPostComment && liveActivity}
      {activityError && <div role="alert">Could not load agent activity. <Button variant="ghost-muted" size="sm" onClick={retry}>Retry</Button></div>}
    </div>;
  return (
    <section aria-label="Task activity" className={embedded ? "flex min-h-0 flex-1 flex-col" : "mt-8 space-y-6"}>
      {embedded ? <ScrollArea scrollbarGutter="stable" fade="vertical" fadeSize="sm" className="min-h-0 flex-1" viewportProps={{ ref: viewport }}>{activity}</ScrollArea> : activity}
      {onPostComment && <ConversationComposer activity={liveActivity} variant={embedded ? "fixed" : "inline"} activityActions={<>
          <Button type="button" variant="ghost-muted" size="icon-xs" aria-label="Scroll to top" title="Scroll to top" onClick={() => scrollComments("top")}><ArrowUp aria-hidden="true" /></Button>
          <Button type="button" variant="ghost-muted" size="icon-xs" aria-label="Scroll to bottom" title="Scroll to bottom" onClick={() => scrollComments("bottom")}><ArrowDown aria-hidden="true" /></Button>
        </>}>
        <CommentInput agents={agents} onPost={onPostComment} agentStatus={agentStatus} />
      </ConversationComposer>}
    </section>
  );
}

function activityKey(comment: TaskComment, run: RunHistoryEntry | undefined, placeholder: boolean) {
  const pendingMetadata = run && !run.progressCommentId && !comment.feedbackStatus && (run.status === "Running" || run.status === "Queued");
  return run && (placeholder || run.progressCommentId === comment.id || pendingMetadata) ? `progress:${run.progressId ?? run.id}` : comment.id;
}

function ActivityMessage({ active, commentRuns, placeholders, onResume, pendingReplyId, runsById, agents, attentionId, onChat, comment, replies = [], agentStatus, onDeleteComment, onAnswerFeedback, onPostComment, nested = false, label, onReply }: {
  active: boolean;
  commentRuns: Map<string, RunHistoryEntry>;
  placeholders: Set<string>;
  onResume?: (runId: string) => Promise<void>;
  pendingReplyId?: string;
  runsById: Map<string, RunHistoryEntry>;
  nested?: boolean;
  onReply?: (agent?: AgentProfile) => void;
  label?: string;
  agents: AgentProfile[];
  onChat?: (comment: TaskComment) => void;
  attentionId?: string;
  comment: TaskComment;
  replies?: TaskComment[];
  agentStatus?: AgentStatus;
  onPostComment?: (body: string, attachments?: AttachmentReference[], parentCommentId?: string) => Promise<void>;
  onDeleteComment?: (id: string) => Promise<void>;
  onAnswerFeedback?: (id: string, body: string) => Promise<void>;
}) {
  const [replying, setReplying] = useState(false);
  const [replyRequest, setReplyRequest] = useState(0);
  const [requestedAgent, setRequestedAgent] = useState<AgentProfile>();
  const commentRun = commentRuns.get(comment.id);
  const placeholder = placeholders.has(comment.id);
  const pendingReply = replies.some(reply => reply.id === pendingReplyId && reply.parentCommentId === comment.id);
  const authorId = commentRun?.agentId ?? (comment.runId ? runsById.get(comment.runId)?.agentId : undefined);
  const authors = agents.filter((agent) => authorId ? agent.id === authorId : agent.name === comment.authorName);
  const replyAgent = !isHumanComment(comment) && authors.length === 1 ? authors[0] : undefined;
  const [threadOpen, setThreadOpen] = useState(true);
  const [observedAttention, setObservedAttention] = useState(attentionId);
  if (observedAttention !== attentionId) {
    setObservedAttention(attentionId);
    if (comment.id === attentionId || replies.some((reply) => reply.id === attentionId)) setThreadOpen(true);
  }
  const replyButton = useRef<HTMLButtonElement>(null);
  const replyInput = useRef<HTMLDivElement>(null);
  const disabled = agentStatus === "Running" || agentStatus === "Queued";
  const feedback = comment.feedbackStatus === "pending" ? <FeedbackInput questions={comment.questions} responseType={comment.responseType} commentId={comment.id} onAnswer={onAnswerFeedback} /> : undefined;
  function requestReply(agent?: AgentProfile) {
    setThreadOpen(true);
    if (onReply) {
      onReply(agent);
      return;
    }
    setRequestedAgent(agent);
    setReplying(true);
    setReplyRequest((value) => value + 1);
    requestAnimationFrame(() => replyInput.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus());
  }
  const actions = placeholder ? commentRun?.canResume && onDeleteComment
    ? <CommentActions comment={comment} onDelete={onDeleteComment} disabled={disabled} />
    : undefined : <>
    {(onPostComment || onReply) && <Button ref={replyButton} type="button" size="xs" variant="comment-header" disabled={disabled}
      onClick={() => requestReply(replyAgent)}><Reply aria-hidden="true" />Reply</Button>}
    {onChat && <Button type="button" size="xs" variant="comment-header" onClick={() => onChat(comment)}><MessageCircle aria-hidden="true" />Chat</Button>}
    <CommentActions comment={comment} replyCount={replies.length} onDelete={onDeleteComment} disabled={disabled} />
  </>;
  return (
    <MessageDisclosure nested={nested} open={threadOpen} onOpenChange={setThreadOpen}
      label={label || comment.authorName || "Agent"}
      createdAt={comment.createdAt} updatedAt={comment.updatedAt} actions={actions}
      status={comment.feedbackStatus && <ConfirmationStatus state={comment.feedbackStatus} />} replyCount={replies.length}
      composer={(replies.length > 0 || replying) && onPostComment && <MessageReplyComposer ref={replyInput} connected={!nested && replies.length > 0}
        activity={pendingReply ? <RunActivity activity={[]} variant="compact" running={agentStatus === "Running"} queued={agentStatus === "Queued"} /> : undefined}>
        <CommentInput replyAgent={replyRequest ? requestedAgent : replyAgent} replyRequest={replyRequest} variant="reply" id={`reply-${comment.id}`} agents={agents} agentStatus={agentStatus} autoFocus={replying}
          onPost={(body, attachments) => onPostComment(body, attachments, comment.id)}
          onSent={() => setReplying(false)}
          onCancel={replies.length ? undefined : () => { setReplying(false); replyButton.current?.focus(); }} />
      </MessageReplyComposer>}
      attention={attentionId === comment.id} id={nested ? `comment-${comment.id}` : undefined}>
      {commentRun && <CommentRun run={commentRun} body={comment.body} active={active} onResume={onResume} />}
      <div id={`comment-content-${comment.id}`}>
        <ConversationMessageBody message={comment} feedback={feedback} embedded />
      </div>
      {replies.length > 0 && <MessageThread gutter={!nested} id={`thread-${comment.id}`} aria-label="Reply thread">
        {groupActivity(replies).toReversed().map(({ message, replies: children }) => <ActivityMessage active={active} commentRuns={commentRuns} placeholders={placeholders} onResume={onResume} pendingReplyId={pendingReplyId} runsById={runsById} key={activityKey(message, commentRuns.get(message.id), placeholders.has(message.id))} nested
          onReply={onPostComment || onReply ? requestReply : undefined}
          agents={agents} attentionId={attentionId} onChat={onChat} comment={message} replies={children} agentStatus={agentStatus}
          label={comment.feedbackStatus && message.runId === comment.runId && isHumanComment(message) ? "Your answer" : undefined}
          onDeleteComment={onDeleteComment} onAnswerFeedback={onAnswerFeedback} />)}
      </MessageThread>}

    </MessageDisclosure>
  );
}

function CommentActions({ comment, replyCount = 0, onDelete, disabled }: {
  comment: TaskComment;
  replyCount?: number;
  onDelete?: (commentId: string) => Promise<void>;
  disabled: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const deletion = useMessageDeletion<string>({ disabled, onDelete: async (id) => { await onDelete?.(id); } });
  async function copy(reference = false) {
    try { await navigator.clipboard.writeText(reference ? commentReference(comment) : [comment.body, ...(comment.questions?.flatMap((item, index) => [`### Question ${index + 1}\n\n${item.question}`, ...(item.recommendation ? [`**Recommendation**\n\n${item.recommendation}`] : [])]) ?? [])].join("\n\n")); toast.success(reference ? "Comment reference copied." : "Message copied."); }
    catch { toast.error("Could not copy message."); }
  }
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild><Button ref={trigger} type="button" size="icon-xs" variant="comment-header" aria-label="Message actions" title="Message actions"><Ellipsis aria-hidden="true" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(event) => { if (deletion.confirmation.open) event.preventDefault(); }}>
        <DropdownMenuItem onSelect={() => void copy()}><Copy aria-hidden="true" />Copy message</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void copy(true)}><Link aria-hidden="true" />Copy comment reference</DropdownMenuItem>
        {onDelete && <DropdownMenuItem variant="destructive" disabled={disabled || deletion.busy} onSelect={() => deletion.request(comment.id, trigger.current)}><Trash2 aria-hidden="true" />Delete message</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <DeleteConfirmation {...deletion.confirmation} title="Delete message?"
      description={`${replyCount ? `Delete this message and its ${replyCount} nested ${replyCount === 1 ? "reply" : "replies"}?` : "Delete this message?"} Files and artifacts used only by these messages will also be deleted. This cannot be undone.`}
      />
  </>;
}

function FeedbackInput({ commentId, responseType, questions, onAnswer }: {
  responseType?: TaskComment["responseType"];
  questions?: TaskComment["questions"];
  commentId: string;
  onAnswer?: (commentId: string, body: string) => Promise<void>;
}) {
  const [body, setBody] = useState("");
  const [answers, setAnswers] = useState<string[]>(() => questions?.map(() => "") ?? []);
  const questionnaire = responseType === "questionnaire";
  const complete = questionnaire ? !!questions?.length && questions.every((_, index) => answers[index]?.trim()) : !!body.trim();
  const [custom, setCustom] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  async function submit(answer = questionnaire ? JSON.stringify(answers) : body) {
    if (!onAnswer || !answer.trim() || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try { await onAnswer(commentId, responseType === "memory" && custom ? `Custom message:\n${answer.trim()}` : answer.trim()); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not submit feedback."); }
    finally { submitting.current = false; setBusy(false); }
  }
  return (
    <div className="space-y-2">
      {questionnaire && questions?.map((item, index) => <QuestionnaireField key={index}
        id={`feedback-${commentId}-${index}`} index={index} question={<Markdown>{item.question}</Markdown>}
        recommendation={item.recommendation ? <Markdown>{item.recommendation}</Markdown> : undefined}>
        <DescriptionEditor variant="prompt" compact collapseOnBlur={false} label="Your answer" id={`feedback-${commentId}-${index}`} labelledBy={`feedback-${commentId}-${index}-question`}
          describedBy={[item.recommendation ? `feedback-${commentId}-${index}-hint` : "", error ? `feedback-error-${commentId}` : ""].filter(Boolean).join(" ") || undefined}
          invalid={!!error} required value={answers[index] ?? ""} disabled={busy}
          placeholder="Enter your answer" onChange={(value) => setAnswers((current) => current.map((answer, i) => i === index ? value : answer))} />
      </QuestionnaireField>)}
      {(!questionnaire && responseType !== "approval" && responseType !== "memory" || custom) && <>
        <DescriptionEditor variant="prompt" compact collapseOnBlur={false} label="Your feedback" id={`feedback-${commentId}`} value={body} disabled={busy} autoFocus={custom}
          placeholder="Share your feedback to continue…"
          onChange={setBody}
          invalid={!!error}
          describedBy={error ? `feedback-error-${commentId}` : undefined} />
      </>}
      {error && <p id={`feedback-error-${commentId}`} role="alert" className="text-sm text-destructive">{error}</p>}
      <ConfirmationActions>{(responseType === "approval" || responseType === "memory") && !custom ? <>
        {responseType === "memory" && <Button type="button" size="sm" variant="outline" disabled={busy || !onAnswer} onClick={() => setCustom(true)}>Custom message</Button>}
        <Button type="button" size="sm" variant="outline" disabled={busy || !onAnswer} onClick={() => void submit("Rejected")}>Reject</Button>
        <Button type="button" size="sm" disabled={busy || !onAnswer} onClick={() => void submit("Approved")}>{busy ? "Submitting…" : "Approve"}</Button>
      </> : <>
        {responseType === "memory" && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setCustom(false)}>Back</Button>}
        <Button type="button" size="sm" disabled={busy || !complete || !onAnswer} onClick={() => void submit()}>
          {busy ? "Submitting…" : "Submit feedback"}
        </Button>
      </>}</ConfirmationActions>
    </div>
  );
}

function CommentInput({ agents, onPost, agentStatus, variant = "default", id = "task-comment", autoFocus = false, onSent, onCancel, replyAgent, replyRequest = 0 }: {
  replyAgent?: AgentProfile;
  replyRequest?: number;
  agents: AgentProfile[];
  onPost: (body: string, attachments?: AttachmentReference[], parentCommentId?: string) => Promise<void>;
  agentStatus?: AgentStatus;
  variant?: "default" | "reply";
  id?: string;
  autoFocus?: boolean;
  onSent?: () => void;
  onCancel?: () => void;
}) {
  const reply = variant === "reply";
  const [attachments, setAttachments] = useState<Artifact[]>([]);
  const [uploading, setUploading] = useState(false);
  const pendingRun = agentStatus === "Running" || agentStatus === "Queued";
  const [body, setBody] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [handledReplyRequest, setHandledReplyRequest] = useState(0);
  if (handledReplyRequest !== replyRequest) {
    setHandledReplyRequest(replyRequest);
    if (replyAgent && !mentionedAgentIds(body, agents).includes(replyAgent.id)) {
      const label = replyAgent.name.replace(/[\\[\]]/g, "\\$&");
      setBody(`[@${label}](${agentMentionPath(replyAgent.id)}) ${body}`);
      setVersion((value) => value + 1);
    }
  }
  async function submit() {
    if ((!body.trim() && !attachments.length) || uploading || submitting.current || pendingRun) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await onPost(body.trim(), attachments.map((artifact) => ({ attachmentId: artifact.id })));
      setAttachments([]);
      setBody("");
      setVersion((value) => value + 1);
      onSent?.();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not send message.");
    } finally { submitting.current = false; setBusy(false); }
  }
  return (
    <DescriptionEditor
      key={version}
      id={id}
      label={reply ? "Your reply" : "Your message"}
      placeholder={reply ? "Reply" : "Send comment"}
      variant={reply ? "reply" : "prompt"}
      autoFocus={autoFocus}
      emptyFocusValue={reply && replyAgent ? `[@${replyAgent.name.replace(/[\\[\]]/g, "\\$&")}](${agentMentionPath(replyAgent.id)}) ` : undefined}
      onSubmit={() => void submit()}
      compact
      value={body}
      onChange={setBody}
      disabled={busy || pendingRun}
      agents={agents}
      artifacts
      actions={
        <PromptSend size={reply ? "icon-xs" : "icon-sm"} disabled={busy || pendingRun || uploading || (!body.trim() && !attachments.length)} onClick={() => void submit()} aria-label={reply ? busy ? "Sending reply" : "Send reply" : busy ? "Sending message" : "Send message"}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <ArrowUp />}
        </PromptSend>
      }
      toolbarActions={<AttachmentPicker onBusyChange={setUploading} compact={reply} disabled={busy || pendingRun} onSelect={(artifact) => setAttachments((items) => [...items.filter((item) => item.id !== artifact.id), artifact])} />}
      footer={<>
        {onCancel && <Button type="button" size="sm" variant="ghost-muted" disabled={busy || uploading} onClick={onCancel}>Cancel</Button>}
        {attachments.map((artifact) => <AttachmentRow key={artifact.id} name={artifact.filename ?? artifact.title} detail="Attached" image={artifact.mediaType?.startsWith("image/")} actions={<Button type="button" size="icon-xs" variant="ghost-muted" disabled={busy || pendingRun || uploading} aria-label={`Remove ${artifact.title}`} onClick={() => setAttachments((items) => items.filter((item) => item.id !== artifact.id))}><X aria-hidden="true" /></Button>} />)}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </>}
    />
  );
}
