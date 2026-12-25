"use client";

import { Flag, LoaderCircle, LogIn, Pencil, Reply, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CommentSkeleton } from "./comment-skeleton";
import { CommentMarkdown } from "./markdown";
import { commentStrings, relativeTime, type CommentStrings } from "./strings";
import { COMMENT_MAX_LENGTH, type CommentItem, type RepliesPage, type ReportReason, type ThreadItem, type ThreadPage } from "./types";

type Props = { locale: Locale; target: string; onCount?: (count: number) => void };

function errorText(text: CommentStrings, cause: unknown) {
  if (cause instanceof ApiError && cause.code && text.errors[cause.code]) return text.errors[cause.code];
  return cause instanceof Error ? cause.message : String(cause);
}

// Luồng bình luận (tải phía trình duyệt khi cuộn tới, trang vẫn tĩnh): mới nhất trước, 20 bình luận mỗi lần, trả lời một tầng.
export default function CommentThread({ locale, target, onCount }: Props) {
  const text = commentStrings(locale);
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const [items, setItems] = useState<ThreadItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [isBanned, setBanned] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [isMoreLoading, setMoreLoading] = useState(false);
  const [reporting, setReporting] = useState<CommentItem | null>(null);

  const apply = useCallback(
    (page: ThreadPage, isAppend: boolean) => {
      setItems((previous) => (isAppend ? [...previous, ...page.items.filter((item) => !previous.some((old) => old.comment.id === item.comment.id))] : page.items));
      setCursor(page.nextCursor ?? null);
      setCount(page.count);
      setBanned(page.viewerBanned);
      onCount?.(page.count);
    },
    [onCount],
  );
  const fetchPage = useCallback((after: string | null) => api<ThreadPage>(`/comments?target=${encodeURIComponent(target)}${after ? `&cursor=${after}` : ""}`), [target]);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (isUserLoading) return;
    let isCancelled = false;
    fetchPage(null).then(
      (page) => {
        if (isCancelled) return;
        apply(page, false);
        setState("ready");
      },
      () => !isCancelled && setState("error"),
    );
    return () => {
      isCancelled = true;
    };
  }, [fetchPage, apply, isUserLoading, attempt]);

  function bump(delta: number) {
    setCount((value) => {
      const next = Math.max(0, value + delta);
      onCount?.(next);
      return next;
    });
  }

  function replace(updated: CommentItem) {
    setItems((list) =>
      list.map((item) =>
        item.comment.id === updated.id ? { ...item, comment: updated } : { ...item, replies: item.replies.map((reply) => (reply.id === updated.id ? updated : reply)) },
      ),
    );
  }

  async function remove(comment: CommentItem) {
    if (!window.confirm(text.confirmDelete)) return;
    try {
      await api(`/comments/${comment.id}`, { method: "DELETE" });
    } catch (cause) {
      toast.error(errorText(text, cause));
      return;
    }
    bump(comment.status === "VISIBLE" ? -1 : 0);
    replace({ ...comment, status: "DELETED", body: undefined, author: undefined, canEdit: false });
    toast.success(text.deleted);
  }

  async function more() {
    setMoreLoading(true);
    try {
      apply(await fetchPage(cursor), true);
    } catch (cause) {
      toast.error(errorText(text, cause));
    } finally {
      setMoreLoading(false);
    }
  }

  const loginHref = `${localePath(locale, "/login/")}?next=${encodeURIComponent(typeof window === "undefined" ? "/" : window.location.pathname)}`;

  return (
    <div data-comment-thread>
      {state === "loading" && <CommentSkeleton label={text.loading} />}
      {state === "error" && (
        <p className="flex items-center gap-3 py-6 text-ui text-muted-foreground">
          {text.loadFailed}
          <Button variant="outline" size="sm" onClick={() => (setState("loading"), setAttempt((value) => value + 1))}>
            {text.retry}
          </Button>
        </p>
      )}
      {state === "ready" && (
        <>
          {!user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card px-4 py-3">
              <p className="text-ui text-foreground">{text.signIn}</p>
              <Button asChild size="sm">
                <a href={loginHref}>
                  <LogIn />
                  {text.signInButton}
                </a>
              </Button>
            </div>
          ) : isBanned ? (
            <p className="border border-border bg-card px-4 py-3 text-ui text-muted-foreground">{text.banned}</p>
          ) : (
            <Composer
              locale={locale}
              placeholder={text.placeholder}
              onSubmit={async (body) => {
                const created = await api<CommentItem>("/comments", { method: "POST", body: { target, body } });
                setItems((list) => [{ comment: created, replies: [], replyCount: 0 }, ...list]);
                bump(1);
              }}
            />
          )}
          {items.length === 0 ? (
            <p className="mt-6 text-ui text-muted-foreground">{text.empty}</p>
          ) : (
            <ul className="mt-6 divide-y divide-border border-y border-border">
              {items.map((item) => (
                <ThreadRow
                  key={item.comment.id}
                  locale={locale}
                  item={item}
                  canReply={Boolean(user) && !isBanned}
                  isSignedIn={Boolean(user)}
                  onReplied={(reply) => {
                    setItems((list) => list.map((entry) => (entry.comment.id === item.comment.id ? { ...entry, replies: [...entry.replies, reply], replyCount: entry.replyCount + 1 } : entry)));
                    bump(1);
                  }}
                  onMoreReplies={(replies, total) => setItems((list) => list.map((entry) => (entry.comment.id === item.comment.id ? { ...entry, replies, replyCount: total } : entry)))}
                  postReply={(body) => api<CommentItem>("/comments", { method: "POST", body: { target, parentId: item.comment.id, body } })}
                  onChanged={replace}
                  onDelete={remove}
                  onReport={setReporting}
                  target={target}
                />
              ))}
            </ul>
          )}
          {cursor && (
            <Button variant="outline" className="mt-4" disabled={isMoreLoading} onClick={more}>
              {text.more}
            </Button>
          )}
          <p className="sr-only" aria-live="polite">
            {text.count(count)}
          </p>
        </>
      )}
      <ReportDialog
        locale={locale}
        comment={reporting}
        onClose={() => setReporting(null)}
        onReported={(comment, hidden) => {
          replace({ ...comment, reported: true, ...(hidden ? { status: "HIDDEN" as const, body: undefined, author: undefined } : {}) });
          if (hidden) bump(-1);
        }}
      />
    </div>
  );
}

function Composer({ locale, placeholder, onSubmit, initial = "", submitLabel, onCancel, autoFocus }: { locale: Locale; placeholder: string; onSubmit: (body: string) => Promise<void>; initial?: string; submitLabel?: string; onCancel?: () => void; autoFocus?: boolean }) {
  const text = commentStrings(locale);
  const [body, setBody] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSending, setSending] = useState(false);
  const length = [...body].length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setSending(true);
    try {
      await onSubmit(body.trim());
      setBody("");
      setError(null);
    } catch (cause) {
      setError(errorText(text, cause));
    } finally {
      setSending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        // ⌘/Ctrl + Enter gửi luôn, như các ô bình luận quen thuộc.
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
        aria-keyshortcuts="Meta+Enter Control+Enter"
        aria-invalid={Boolean(error)}
        placeholder={placeholder} aria-label={placeholder} maxLength={COMMENT_MAX_LENGTH} className="min-h-24 bg-card" autoFocus={autoFocus} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-meta text-muted-foreground">
          {length > COMMENT_MAX_LENGTH * 0.8 && <span className="ml-2 tabular-nums">{length}/{COMMENT_MAX_LENGTH}</span>}
        </p>
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              {text.cancel}
            </Button>
          )}
          <Button type="submit" size="sm" disabled={isSending || !body.trim()}>
            {isSending && <LoaderCircle className="animate-spin" />}
            {isSending ? text.sending : (submitLabel ?? text.send)}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="bg-destructive/10 px-3 py-2 text-ui text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

type RowProps = {
  locale: Locale;
  item: ThreadItem;
  canReply: boolean;
  isSignedIn: boolean;
  target: string;
  onReplied: (reply: CommentItem) => void;
  onMoreReplies: (replies: CommentItem[], total: number) => void;
  postReply: (body: string) => Promise<CommentItem>;
  onChanged: (comment: CommentItem) => void;
  onDelete: (comment: CommentItem) => Promise<void>;
  onReport: (comment: CommentItem) => void;
};

function ThreadRow({ locale, item, canReply, isSignedIn, onReplied, onMoreReplies, postReply, onChanged, onDelete, onReport }: RowProps) {
  const text = commentStrings(locale);
  const [isReplying, setReplying] = useState(false);
  const [isLoadingReplies, setLoadingReplies] = useState(false);
  const hidden = item.replyCount - item.replies.length;

  async function loadAllReplies() {
    setLoadingReplies(true);
    try {
      let all: CommentItem[] = [];
      let cursor: string | null | undefined = null;
      do {
        const page: RepliesPage = await api<RepliesPage>(`/comments/${item.comment.id}/replies${cursor ? `?cursor=${cursor}` : ""}`);
        all = [...all, ...page.items];
        cursor = page.nextCursor;
      } while (cursor && all.length < 200);
      onMoreReplies(all, Math.max(item.replyCount, all.length));
    } finally {
      setLoadingReplies(false);
    }
  }

  return (
    <li className="py-5">
      <CommentView locale={locale} comment={item.comment} isSignedIn={isSignedIn} onReply={canReply && item.comment.status === "VISIBLE" ? () => setReplying((value) => !value) : undefined} onChanged={onChanged} onDelete={onDelete} onReport={onReport} />
      {(item.replies.length > 0 || isReplying || hidden > 0) && (
        <div className="mt-4 flex flex-col gap-4 pl-11">
          {item.replies.map((reply) => (
            <CommentView key={reply.id} locale={locale} comment={reply} isSignedIn={isSignedIn} onChanged={onChanged} onDelete={onDelete} onReport={onReport} />
          ))}
          {hidden > 0 && (
            <button type="button" disabled={isLoadingReplies} onClick={loadAllReplies} className="self-start text-ui font-semibold text-primary hover:underline disabled:opacity-60">
              {text.moreReplies(hidden)}
            </button>
          )}
          {isReplying && (
            <Composer
              locale={locale}
              placeholder={text.replyPlaceholder}
              autoFocus
              onCancel={() => setReplying(false)}
              onSubmit={async (body) => {
                onReplied(await postReply(body));
                setReplying(false);
              }}
            />
          )}
        </div>
      )}
    </li>
  );
}

// Link tới một bình luận (#comment-<id>, vd từ Quản trị): luồng tải sau khi trình duyệt đã tìm mỏ neo, nên tự cuộn khi dòng đó hiện ra.
function scrollToLinked(node: HTMLElement | null) {
  if (node && window.location.hash === `#${node.id}`) node.scrollIntoView({ block: "center" });
}

function CommentView({ locale, comment, isSignedIn, onReply, onChanged, onDelete, onReport }: { locale: Locale; comment: CommentItem; isSignedIn: boolean; onReply?: () => void; onChanged: (comment: CommentItem) => void; onDelete: (comment: CommentItem) => Promise<void>; onReport: (comment: CommentItem) => void }) {
  const text = commentStrings(locale);
  const [isEditing, setEditing] = useState(false);
  const placeholder = comment.status === "DELETED" ? text.deleted : comment.status === "HIDDEN" && !comment.mine ? text.hiddenOther : null;

  if (placeholder) {
    return <p className="text-ui text-muted-foreground italic">{placeholder}</p>;
  }
  const author = comment.author;
  const name = author?.name ?? "—";
  const nameNode = author?.username ? (
    <a href={localePath(locale, `/u/${author.username}/`)} className="hover:text-primary hover:underline">
      {name}
    </a>
  ) : (
    name
  );

  return (
    <article ref={scrollToLinked} className="flex scroll-mt-32 gap-3" id={`comment-${comment.id}`}>
      <Avatar className="mt-0.5 size-8 shrink-0">
        {author?.avatarUrl && <AvatarImage src={author.avatarUrl} alt="" referrerPolicy="no-referrer" />}
        <MemberFallback id={author?.id} name={author?.name} className="text-meta" />
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-ui font-semibold text-foreground">{nameNode}</span>
          <time dateTime={comment.createdAt} className="text-meta text-muted-foreground" title={new Date(comment.createdAt).toLocaleString(intlLocale(locale))}>
            {relativeTime(comment.createdAt, locale)}
            {comment.editedAt && ` (${text.edited})`}
          </time>
        </p>
        {comment.status === "HIDDEN" && comment.mine && <p className="mt-1 bg-warning/10 px-2 py-1 text-meta text-warning">{text.hiddenMine}</p>}
        {isEditing ? (
          <div className="mt-2">
            <Composer
              locale={locale}
              placeholder={text.placeholder}
              initial={comment.body ?? ""}
              submitLabel={text.save}
              autoFocus
              onCancel={() => setEditing(false)}
              onSubmit={async (body) => {
                onChanged(await api<CommentItem>(`/comments/${comment.id}`, { method: "PATCH", body: { body } }));
                setEditing(false);
              }}
            />
          </div>
        ) : (
          <CommentMarkdown source={comment.body ?? ""} className="comment-body mt-1" />
        )}
        {!isEditing && (
          <div className="mt-1.5 -ml-2 flex flex-wrap items-center">
            {onReply && (
              <ActionButton onClick={onReply} icon={<Reply />}>
                {text.reply}
              </ActionButton>
            )}
            {comment.canEdit && (
              <ActionButton onClick={() => setEditing(true)} icon={<Pencil />}>
                {text.edit}
              </ActionButton>
            )}
            {comment.mine && (
              <ActionButton onClick={() => onDelete(comment).catch(() => undefined)} icon={<Trash2 />}>
                {text.delete}
              </ActionButton>
            )}
            {isSignedIn && !comment.mine && (
              <ActionButton onClick={() => onReport(comment)} icon={<Flag />} disabled={comment.reported}>
                {comment.reported ? text.reported : text.report}
              </ActionButton>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

function ActionButton({ children, icon, onClick, disabled }: { children: React.ReactNode; icon: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cn("inline-flex h-8 cursor-pointer items-center gap-1.5 px-2 text-meta font-medium text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent [&_svg]:size-3.5")}>
      {icon}
      {children}
    </button>
  );
}

const REASONS: ReportReason[] = ["SPAM", "ABUSE", "OFF_TOPIC", "OTHER"];

function ReportDialog({ locale, comment, onClose, onReported }: { locale: Locale; comment: CommentItem | null; onClose: () => void; onReported: (comment: CommentItem, hidden: boolean) => void }) {
  const text = commentStrings(locale);
  const [reason, setReason] = useState<ReportReason>("SPAM");
  const [note, setNote] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isSending, setSending] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!comment) return;
    setSending(true);
    try {
      const response = await api<{ hidden: boolean }>(`/comments/${comment.id}/reports`, { method: "POST", body: { reason, note: note.trim() || undefined } });
      setResult({ ok: true, message: text.reportThanks });
      onReported(comment, response.hidden);
    } catch (cause) {
      setResult({ ok: false, message: errorText(text, cause) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open={comment !== null} onOpenChange={(open) => !open && (onClose(), setResult(null), setNote(""))}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{text.reportTitle}</DialogTitle>
          <DialogDescription>{text.reportLead}</DialogDescription>
        </DialogHeader>
        {result?.ok ? (
          <p role="status" className="bg-success-bg px-3 py-2.5 text-ui text-success">
            {result.message}
          </p>
        ) : (
          <form onSubmit={send} className="flex flex-col gap-3">
            <div role="radiogroup" aria-label={text.reportTitle} className="flex flex-col border-y border-border">
              {REASONS.map((value) => (
                <label key={value} className="flex cursor-pointer items-center gap-3 border-b border-border py-2.5 text-ui last:border-b-0">
                  <input type="radio" name="report-reason" value={value} checked={reason === value} onChange={() => setReason(value)} className="size-4 accent-primary" />
                  {text.reasons[value]}
                </label>
              ))}
            </div>
            <Textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder={text.reportNote} aria-label={text.reportNote} className="min-h-16" />
            {result && !result.ok && <p className="bg-destructive/10 px-3 py-2 text-ui text-destructive">{result.message}</p>}
            <Button type="submit" disabled={isSending}>
              {text.reportSend}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
