"use client";

import { ArrowUp, Check, Copy, History, Lock, Maximize2, MessageSquare, Minimize2, Sparkles, SquarePen, Swords, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/features/api/client";
import { OptInLine } from "@/features/account/optin-prompt";
import { useCurrentUser } from "@/features/auth/current-user";
import { challengePath, challengeTitle } from "@/features/challenge/challenge";
import { localePath, type Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import {
  addMessage,
  blocks,
  createSseParser,
  errorKey,
  firstName,
  getChat,
  historyFor,
  type Inline,
  loadRecent,
  MAX_QUESTION,
  newConversation,
  openConversation,
  type OttoDone,
  type OttoMessage,
  type OttoSource,
  type OttoStatus,
  outcomeError,
  plainText,
  remaining,
  saveConversation,
  setStatus,
  subscribeChat,
  suggestionKeys,
  updateMessage,
} from "./ask-otto";
import { Mascot } from "./mascot";
import { companionStrings } from "./strings";
import { useTodayChallenge } from "./use-today-challenge";

// Khung chat "Hỏi Otto" (làm lại 13/12/2026: chủ dự án thấy chật). Máy tính: popover 420×640, nút mở rộng ~720px; điện thoại:
// tấm che toàn màn hình. Đầu khung: Otto + "Trợ lý ôn tập", cuộc trò chuyện mới, gần đây (5 cuộc, localStorage), mở rộng,
// đóng. Màn trống: lời chào gọi tên, 4 gợi ý theo người xem, thử thách hôm nay. Ô nhập tự cao, Enter gửi, Shift+Enter xuống
// dòng; danh sách tin là role="log" để trình đọc màn hình đọc câu trả lời khi xong.

const EMPTY: ReturnType<typeof getChat> = { messages: [], status: null, conversationId: "", recent: [] };

function useChat() {
  return useSyncExternalStore(subscribeChat, getChat, () => EMPTY);
}

function csrfToken() {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : undefined;
}

export async function askOtto(question: string, locale: Locale) {
  const history = historyFor(getChat().messages);
  addMessage({ role: "user", text: question });
  const id = addMessage({ role: "assistant", text: "", streaming: true });
  const finish = (change: Partial<OttoMessage>) => updateMessage(id, (m) => ({ ...m, streaming: false, ...change }));
  try {
    const token = csrfToken();
    const response = await fetch("/api/otto/ask", {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "text/event-stream, application/json", "Content-Type": "application/json", ...(token ? { "X-XSRF-TOKEN": token } : {}) },
      body: JSON.stringify({ lang: locale, question, history }),
    });
    if (!response.ok || !response.body) {
      const problem = (await response.json().catch(() => null)) as { error?: string } | null;
      const key = errorKey(response.status, problem?.error);
      const status = getChat().status;
      if (key === "quota" && status) setStatus({ ...status, used: status.limit });
      finish({ error: key });
      return;
    }
    const parse = createSseParser(({ event, data }) => {
      const value = JSON.parse(data) as unknown;
      if (event === "sources") updateMessage(id, (m) => ({ ...m, sources: value as OttoSource[] }));
      else if (event === "delta") updateMessage(id, (m) => ({ ...m, text: m.text + (value as { t: string }).t }));
      else if (event === "done") {
        const done = value as OttoDone;
        const status = getChat().status;
        if (status) setStatus({ ...status, used: done.used, limit: done.limit });
        finish({ error: outcomeError(done.outcome) });
        saveConversation();
      }
    });
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parse(decoder.decode(value, { stream: true }));
    }
    updateMessage(id, (m) => (m.streaming ? { ...m, streaming: false, error: m.text ? undefined : "failed" } : m));
  } catch {
    finish({ error: "failed" });
  }
}

export function AskOttoChat({ locale, onClose, isExpanded, onToggleExpand, className }: { locale: Locale; onClose: () => void; isExpanded?: boolean; onToggleExpand?: () => void; className?: string }) {
  const t = companionStrings(locale).ask;
  const { user, isLoading } = useCurrentUser();
  const { messages, status, recent } = useChat();
  const [draft, setDraft] = useState("");
  const [isHistoryOpen, setHistoryOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isBusy = messages.some((m) => m.streaming);
  const left = status ? remaining(status.used, status.limit) : null;
  const isOut = left === 0;

  useEffect(loadRecent, []);

  useEffect(() => {
    if (!user) return;
    let isCancelled = false;
    api<OttoStatus>("/otto/status")
      .then((value) => !isCancelled && setStatus(value))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [user]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Ô nhập tự cao theo chữ, tối đa ~6 dòng.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }, [draft]);

  function submit(text: string) {
    const question = text.trim();
    if (!question || question.length > MAX_QUESTION || isBusy || isOut || !user) return;
    setDraft("");
    void askOtto(question, locale);
  }

  const signInHref = `${localePath(locale, "/login/")}?next=${encodeURIComponent(typeof window === "undefined" ? localePath(locale, "/") : window.location.pathname)}`;
  const iconButton = "flex size-8 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className={cn("relative flex min-h-0 w-full min-w-0 flex-col", className)}>
      <div className="flex h-14 shrink-0 items-center gap-1.5 border-b border-border pr-2 pl-3">
        <Mascot mood="happy" className="size-8 shrink-0" />
        <div className="min-w-0 flex-1 pl-0.5">
          <h2 className="truncate text-item text-foreground">{t.otto}</h2>
          <p className="truncate text-meta text-muted-foreground">{t.subtitle}</p>
        </div>
        {user && (
          <button type="button" onClick={newConversation} disabled={isBusy || messages.length === 0} aria-label={t.newChat} title={t.newChat} className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 bg-primary px-2.5 text-meta font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
            <SquarePen className="size-3.5" aria-hidden="true" />
            <span aria-hidden="true">{isExpanded ? t.newChat : t.newChatShort}</span>
          </button>
        )}
        {user && (
          <button type="button" onClick={() => setHistoryOpen(!isHistoryOpen)} aria-label={t.history} title={t.history} aria-expanded={isHistoryOpen} disabled={isBusy} className={cn(iconButton, isHistoryOpen && "bg-item-hover text-foreground")}>
            <History className="size-4" aria-hidden="true" />
          </button>
        )}
        {onToggleExpand && (
          <button type="button" onClick={onToggleExpand} aria-label={isExpanded ? t.collapse : t.expand} title={isExpanded ? t.collapse : t.expand} className={iconButton}>
            {isExpanded ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
          </button>
        )}
        <button type="button" onClick={onClose} aria-label={companionStrings(locale).close} title={companionStrings(locale).close} className={iconButton}>
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      {isHistoryOpen && (
        <div className="absolute inset-x-0 top-14 z-10 max-h-72 overflow-y-auto border-b border-border bg-popover shadow-popover">
          <p className="px-3 pt-2.5 pb-1 text-label text-muted-foreground">{t.history}</p>
          {recent.length === 0 ? (
            <p className="px-3 pb-3 text-desc text-muted-foreground">{t.historyEmpty}</p>
          ) : (
            <ul className="pb-1">
              {recent.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => {
                      openConversation(conversation.id);
                      setHistoryOpen(false);
                    }}
                    className="flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2 text-left text-desc text-foreground hover:bg-item-hover"
                  >
                    <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{conversation.title}</span>
                    <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{new Date(conversation.at).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "2-digit", month: "2-digit" })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div ref={listRef} role="log" aria-live="polite" aria-busy={isBusy} className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto p-4", isExpanded && "px-6")}>
        {messages.length === 0 ? (
          <Welcome locale={locale} isSignedIn={Boolean(user)} isLoading={isLoading} name={firstName(user?.name, locale)} tier={status?.tier} isOut={isOut} signInHref={signInHref} onAsk={submit} onClose={onClose} />
        ) : (
          messages.map((message) => <Bubble key={message.id} message={message} locale={locale} />)
        )}
      </div>

      <div className="shrink-0 border-t border-border px-3 pt-3 pb-2">
        {!user && !isLoading ? (
          <div className="grid gap-2 pb-1">
            <p className="text-desc text-foreground">{t.signIn}</p>
            <Link href={signInHref} onClick={onClose} className="inline-flex h-9 w-fit items-center bg-primary px-3 text-ui font-medium text-primary-foreground hover:bg-primary/90">
              {t.signInAction}
            </Link>
          </div>
        ) : isOut ? (
          <div className="grid gap-2 pb-1">
            <p className="text-desc text-foreground">{status?.tier === "MAX" || status?.tier === "PRO" ? t.upsellMax : t.upsell}</p>
            {status?.tier === "FREE" && (
              <Link href={`${localePath(locale, "/pro/")}?ref=ask-otto`} onClick={onClose} className="inline-flex h-9 w-fit items-center bg-primary px-3 text-ui font-medium text-primary-foreground hover:bg-primary/90">
                {t.upsellAction}
              </Link>
            )}
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit(draft);
            }}
            className="grid gap-1.5"
          >
            <div className="flex items-end gap-2 border border-input bg-background p-1.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
              <label htmlFor="ask-otto-input" className="sr-only">
                {t.title}
              </label>
              <textarea
                id="ask-otto-input"
                ref={inputRef}
                value={draft}
                maxLength={MAX_QUESTION}
                rows={1}
                placeholder={t.placeholder}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    submit(draft);
                  }
                }}
                className="max-h-40 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-ui text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
              />
              <button type="submit" disabled={isBusy || !draft.trim()} aria-label={t.send} title={t.send} className="flex size-9 shrink-0 cursor-pointer items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
              <span className="min-w-0 truncate">{status && left !== null ? t.remaining(left, status.limit) : " "}</span>
              <span className="shrink-0 tabular-nums">{t.count(draft.length)}</span>
            </div>
          </form>
        )}
        {user && <OptInLine locale={locale} />}
        <p className="mt-1 text-meta text-muted-foreground">{t.disclaimer}</p>
      </div>
    </div>
  );
}

// Màn trống: Otto, lời chào gọi tên, 4 câu gợi ý theo người xem, thử thách hôm nay, ghi chú riêng tư.
function Welcome({ locale, isSignedIn, isLoading, name, tier, isOut, signInHref, onAsk, onClose }: { locale: Locale; isSignedIn: boolean; isLoading: boolean; name?: string; tier?: OttoStatus["tier"]; isOut: boolean; signInHref: string; onAsk: (question: string) => void; onClose: () => void }) {
  const t = companionStrings(locale);
  const challenge = useTodayChallenge();
  return (
    <div className="grid min-w-0 gap-4">
      <div className="flex min-w-0 flex-col items-center gap-2 pt-2 text-center">
        <Mascot mood="cheer" className="size-16" />
        <p className="text-item text-foreground">{t.ask.greeting(isSignedIn ? name : undefined)}</p>
        <p className="max-w-80 text-desc text-muted-foreground">{t.ask.lead}</p>
      </div>
      {isSignedIn ? (
        <div className="grid min-w-0 gap-1.5">
          {suggestionKeys(tier).map((key) => (
            <button key={key} type="button" onClick={() => onAsk(t.ask.suggestions[key])} disabled={isOut} className="flex min-w-0 cursor-pointer items-center gap-2 border border-border px-3 py-2 text-left text-desc text-foreground hover:bg-item-hover disabled:cursor-not-allowed disabled:opacity-50">
              <Sparkles className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1 wrap-anywhere">{t.ask.suggestions[key]}</span>
            </button>
          ))}
        </div>
      ) : (
        !isLoading && (
          <Link href={signInHref} onClick={onClose} className="inline-flex h-9 w-fit items-center justify-self-center bg-primary px-3 text-ui font-medium text-primary-foreground hover:bg-primary/90">
            {t.ask.signInAction}
          </Link>
        )
      )}
      {challenge && (
        <div className="flex min-w-0 items-center gap-3 border border-border bg-card px-3 py-2.5">
          <Swords className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-label text-muted-foreground">{t.challengeLabel}</span>
            <span className="block truncate text-desc text-foreground" title={challengeTitle(challenge, locale)}>
              {challengeTitle(challenge, locale)}
            </span>
          </span>
          <Link href={challengePath(locale)} onClick={onClose} className="inline-flex h-8 shrink-0 items-center border border-border px-2.5 text-meta font-medium text-foreground hover:bg-item-hover">
            {t.ask.challengeTry}
          </Link>
        </div>
      )}
      <p className="text-meta text-muted-foreground">{t.ask.privacy}</p>
    </div>
  );
}

function Bubble({ message, locale }: { message: OttoMessage; locale: Locale }) {
  const t = companionStrings(locale).ask;
  const { isCopied, copy } = useCopy();
  if (message.role === "user") {
    return (
      <div className="flex min-w-0 justify-end">
        <p className="max-w-[85%] min-w-0 bg-primary px-3 py-2 text-desc whitespace-pre-wrap wrap-anywhere text-primary-foreground">
          <span className="sr-only">{t.you}: </span>
          {message.text}
        </p>
      </div>
    );
  }
  const isWaiting = message.streaming && !message.text;
  return (
    <div className="flex min-w-0 items-start gap-2">
      <Mascot mood={message.streaming ? "thinking" : "happy"} className="mt-0.5 size-7 shrink-0" />
      <div className="grid max-w-[92%] min-w-0 flex-1 gap-2">
        <div className="grid min-w-0 gap-2 bg-muted px-3 py-2 text-desc wrap-anywhere text-foreground">
          <span className="sr-only">{t.otto}: </span>
          {isWaiting ? <p className="text-muted-foreground">{t.thinking}</p> : <Answer text={message.text} />}
          {message.error && <p className="text-destructive">{t.errors[message.error]}</p>}
        </div>
        {message.sources && message.sources.length > 0 && !message.streaming && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5" aria-label={t.sources}>
            {message.sources.map((source) => (
              <Link key={source.href} href={source.href} title={source.title} className="inline-flex max-w-full min-w-0 items-center gap-1 border border-border px-2 py-0.5 text-meta text-foreground hover:bg-item-hover">
                {source.locked && <Lock className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />}
                <span className="min-w-0 truncate">{source.title}</span>
                {source.locked && <span className="shrink-0 text-muted-foreground">({t.pro})</span>}
              </Link>
            ))}
          </div>
        )}
        {!message.streaming && message.text && !message.error && (
          <button type="button" onClick={() => void copy(plainText(message.text, window.location.origin))} className="inline-flex h-7 w-fit cursor-pointer items-center gap-1.5 px-1.5 text-meta text-muted-foreground hover:bg-item-hover hover:text-foreground">
            {isCopied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {isCopied ? t.copied : t.copy}
          </button>
        )}
      </div>
    </div>
  );
}

function Answer({ text }: { text: string }) {
  return (
    <>
      {blocks(text).map((block, index) =>
        block.kind === "p" ? (
          <p key={index}>
            <Inlines items={block.inline} />
          </p>
        ) : (
          <ul key={index} className="grid min-w-0 list-disc gap-1 pl-4">
            {block.items.map((item, i) => (
              <li key={i}>
                <Inlines items={item} />
              </li>
            ))}
          </ul>
        ),
      )}
    </>
  );
}

function Inlines({ items }: { items: Inline[] }) {
  return (
    <>
      {items.map((item, index) => (
        <Fragment key={index}>
          {item.kind === "link" ? (
            <Link href={item.href} className="font-medium text-primary underline-offset-2 hover:underline">
              {item.text}
            </Link>
          ) : item.kind === "code" ? (
            <code className="bg-background px-1 font-mono text-[0.9em] wrap-anywhere">{item.text}</code>
          ) : item.kind === "bold" ? (
            <strong className="font-semibold">{item.text}</strong>
          ) : (
            item.text
          )}
        </Fragment>
      ))}
    </>
  );
}
