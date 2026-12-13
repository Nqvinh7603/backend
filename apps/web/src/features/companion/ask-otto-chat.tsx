"use client";

import { ArrowUp, Check, ChevronRight, Copy, History, Lock, Maximize2, MessageSquare, Minimize2, SquarePen, Swords, X } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
  shownSources,
  sourceTopic,
  subscribeChat,
  suggestionKeys,
  updateMessage,
} from "./ask-otto";
import { Mascot } from "./mascot";
import { companionStrings } from "./strings";
import { useTodayChallenge } from "./use-today-challenge";

// Khung chat "Hỏi Otto" (làm lại lần 2, 13/12/2026: chủ dự án thấy xấu, dày). Máy tính: popover 440×680, mở rộng 760px;
// điện thoại: tấm che toàn màn hình. Đầu khung 56px: Otto 32px + "Trợ lý ôn tập", các nút icon 32px có tooltip (mới, gần đây,
// menu "⋯" do Otto truyền vào, mở rộng, đóng). Tin của Otto là chữ thường 14/1.6 không khung, tin của bạn là bong bóng navy.
// Nguồn gập sẵn ("Nguồn · 2"). Chờ chữ đầu: ba chấm. Tự cuộn theo câu trả lời, trừ khi người xem đã cuộn lên đọc.
// Ô nhập bo 12px, nút gửi nằm trong, tự cao tới 5 dòng; Enter gửi, Shift+Enter xuống dòng. Danh sách tin là role="log".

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

export function AskOttoChat({ locale, onClose, isExpanded, onToggleExpand, menu, className }: { locale: Locale; onClose: () => void; isExpanded?: boolean; onToggleExpand?: () => void; menu?: ReactNode; className?: string }) {
  const t = companionStrings(locale).ask;
  const { user, isLoading } = useCurrentUser();
  const { messages, status, recent } = useChat();
  const [draft, setDraft] = useState("");
  const [isHistoryOpen, setHistoryOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Tự cuộn: bám đáy khi người xem đang ở gần đáy; cuộn lên đọc thì thôi bám, gửi câu mới thì bám lại.
  const stickRef = useRef(true);
  const lastTopRef = useRef(0);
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

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list || !stickRef.current) return;
    const isReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Đang chảy chữ: nhảy thẳng (cuộn mượt liên tục sẽ trễ sau chữ); tin mới: cuộn mượt.
    list.scrollTo({ top: list.scrollHeight, behavior: isBusy || isReduced ? "auto" : "smooth" });
  }, [messages, isBusy]);

  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    const isNearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
    if (isNearBottom) stickRef.current = true;
    else if (list.scrollTop < lastTopRef.current - 2) stickRef.current = false;
    lastTopRef.current = list.scrollTop;
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Ô nhập tự cao theo chữ, tối đa 5 dòng (5 × 20px + 16px đệm).
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, 116)}px`;
  }, [draft]);

  function submit(text: string) {
    const question = text.trim();
    if (!question || question.length > MAX_QUESTION || isBusy || isOut || !user) return;
    setDraft("");
    stickRef.current = true;
    void askOtto(question, locale);
  }

  const signInHref = `${localePath(locale, "/login/")}?next=${encodeURIComponent(typeof window === "undefined" ? localePath(locale, "/") : window.location.pathname)}`;
  const canSend = !isBusy && Boolean(draft.trim());

  return (
    <TooltipProvider delayDuration={400}>
      <div className={cn("relative flex min-h-0 w-full min-w-0 flex-col bg-popover", className)}>
        <div className="flex h-14 shrink-0 items-center gap-1 border-b border-border pr-3 pl-5">
          <Mascot mood="happy" className="size-8 shrink-0" />
          <div className="min-w-0 flex-1 pl-2">
            <h2 className="truncate otto-title text-foreground">{t.otto}</h2>
            <p className="truncate text-meta text-muted-foreground">{t.subtitle}</p>
          </div>
          {user && (
            <HeaderButton label={t.newChat} onClick={newConversation} disabled={isBusy || messages.length === 0}>
              <SquarePen className="size-4" aria-hidden="true" />
            </HeaderButton>
          )}
          {user && (
            <HeaderButton label={t.history} onClick={() => setHistoryOpen(!isHistoryOpen)} disabled={isBusy} isPressed={isHistoryOpen}>
              <History className="size-4" aria-hidden="true" />
            </HeaderButton>
          )}
          {menu}
          {onToggleExpand && (
            <HeaderButton label={isExpanded ? t.collapse : t.expand} onClick={onToggleExpand}>
              {isExpanded ? <Minimize2 className="size-4" aria-hidden="true" /> : <Maximize2 className="size-4" aria-hidden="true" />}
            </HeaderButton>
          )}
          <HeaderButton label={companionStrings(locale).close} onClick={onClose}>
            <X className="size-4" aria-hidden="true" />
          </HeaderButton>
        </div>

        {isHistoryOpen && (
          <div className="absolute inset-x-0 top-14 z-10 max-h-72 overflow-y-auto border-b border-border bg-popover py-2 shadow-popover">
            <p className="px-5 pt-1 pb-2 text-label text-muted-foreground">{t.history}</p>
            {recent.length === 0 ? (
              <p className="px-5 pb-2 text-desc text-muted-foreground">{t.historyEmpty}</p>
            ) : (
              <ul>
                {recent.map((conversation) => (
                  <li key={conversation.id}>
                    <button
                      type="button"
                      onClick={() => {
                        openConversation(conversation.id);
                        setHistoryOpen(false);
                      }}
                      className="flex h-10 w-full min-w-0 cursor-pointer items-center gap-3 px-5 text-left text-ui text-foreground hover:bg-item-hover"
                    >
                      <MessageSquare className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      <span className="min-w-0 flex-1 truncate">{conversation.title}</span>
                      <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{new Date(conversation.at).toLocaleDateString(locale === "vi" ? "vi-VN" : "en-GB", { day: "2-digit", month: "2-digit" })}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div ref={listRef} onScroll={onScroll} role="log" aria-live="polite" aria-busy={isBusy} className={cn("flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto p-5", isExpanded && "px-8")}>
          {messages.length === 0 ? (
            <Welcome locale={locale} isSignedIn={Boolean(user)} isLoading={isLoading} name={firstName(user?.name, locale)} tier={status?.tier} isOut={isOut} signInHref={signInHref} onAsk={submit} onClose={onClose} />
          ) : (
            messages.map((message) => <Bubble key={message.id} message={message} locale={locale} />)
          )}
        </div>

        <div className={cn("shrink-0 px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]", isExpanded && "px-8")}>
          {!user && !isLoading ? (
            <div className="grid gap-3 border-t border-border pt-4">
              <p className="text-desc text-foreground">{t.signIn}</p>
              <Link href={signInHref} onClick={onClose} className="inline-flex h-9 w-fit items-center bg-primary px-4 text-ui font-medium text-primary-foreground hover:bg-primary/90">
                {t.signInAction}
              </Link>
            </div>
          ) : isOut ? (
            <div className="grid gap-3 border-t border-border pt-4">
              <p className="text-desc text-foreground">{status?.tier === "MAX" || status?.tier === "PRO" ? t.upsellMax : t.upsell}</p>
              {status?.tier === "FREE" && (
                <Link href={`${localePath(locale, "/pro/")}?ref=ask-otto`} onClick={onClose} className="inline-flex h-9 w-fit items-center bg-primary px-4 text-ui font-medium text-primary-foreground hover:bg-primary/90">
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
              className="grid gap-2"
            >
              <div className="flex items-end gap-2 rounded-[12px] border border-border-strong bg-background py-1 pr-1 pl-3 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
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
                  className="max-h-[116px] min-h-9 min-w-0 flex-1 resize-none bg-transparent py-2 text-ui text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                />
                <button
                  type="submit"
                  disabled={!canSend}
                  aria-label={t.send}
                  title={t.send}
                  className={cn(
                    "mb-0.5 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed",
                    canSend ? "bg-primary text-primary-foreground hover:bg-primary/90" : "bg-muted text-muted-foreground",
                  )}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                </button>
              </div>
              <p className="flex min-w-0 items-center gap-2 px-1 text-meta text-muted-foreground">
                <span className="min-w-0 flex-1 truncate">
                  {status && left !== null ? `${t.remaining(left, status.limit)} · ` : ""}
                  {t.disclaimer}
                </span>
                {draft.length > MAX_QUESTION - 100 && <span className="shrink-0 tabular-nums">{t.count(draft.length)}</span>}
              </p>
            </form>
          )}
          {user && <OptInLine locale={locale} />}
        </div>
      </div>
    </TooltipProvider>
  );
}

// Nút icon ở đầu khung chat (dùng chung cho menu "⋯" của Otto): 32px, không nền, bo nhẹ.
export const OTTO_ICON_BUTTON =
  "flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

function HeaderButton({ label, onClick, disabled, isPressed, children }: { label: string; onClick: () => void; disabled?: boolean; isPressed?: boolean; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={isPressed} className={cn(OTTO_ICON_BUTTON, isPressed && "bg-item-hover text-foreground")}>
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

// Màn trống: Otto vui, lời chào gọi tên, 4 gợi ý dạng viên (bấm là gửi), thử thách hôm nay, ghi chú riêng tư.
function Welcome({ locale, isSignedIn, isLoading, name, tier, isOut, signInHref, onAsk, onClose }: { locale: Locale; isSignedIn: boolean; isLoading: boolean; name?: string; tier?: OttoStatus["tier"]; isOut: boolean; signInHref: string; onAsk: (question: string) => void; onClose: () => void }) {
  const t = companionStrings(locale);
  const challenge = useTodayChallenge();
  return (
    <div className="my-auto grid min-w-0 gap-6">
      <div className="flex min-w-0 flex-col items-center gap-3 text-center">
        <Mascot mood="happy" className="size-16" />
        <div className="grid gap-1">
          <p className="text-subhead text-foreground">{t.ask.greeting(isSignedIn ? name : undefined)}</p>
          <p className="mx-auto max-w-80 text-desc text-muted-foreground">{t.ask.lead}</p>
        </div>
      </div>
      {isSignedIn ? (
        <div className="flex min-w-0 flex-wrap justify-center gap-2">
          {suggestionKeys(tier).map((key) => (
            <button key={key} type="button" onClick={() => onAsk(t.ask.suggestions[key])} disabled={isOut} className="inline-flex min-h-9 max-w-full cursor-pointer items-center rounded-full border border-border-strong px-4 py-1.5 text-left text-ui text-foreground transition-colors hover:border-primary hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-50">
              <span className="min-w-0 wrap-anywhere">{t.ask.suggestions[key]}</span>
            </button>
          ))}
        </div>
      ) : (
        !isLoading && (
          <Link href={signInHref} onClick={onClose} className="inline-flex h-9 w-fit items-center justify-self-center bg-primary px-4 text-ui font-medium text-primary-foreground hover:bg-primary/90">
            {t.ask.signInAction}
          </Link>
        )
      )}
      {challenge && (
        <Link href={challengePath(locale)} onClick={onClose} className="group flex min-w-0 items-center gap-3 rounded-[12px] border border-border px-4 py-3 transition-colors hover:bg-item-hover">
          <Swords className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-meta text-muted-foreground">{t.challengeLabel}</span>
            <span className="block truncate text-ui font-medium text-foreground" title={challengeTitle(challenge, locale)}>
              {challengeTitle(challenge, locale)}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-meta font-medium text-primary">
            {t.ask.challengeTry}
            <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
          </span>
        </Link>
      )}
      <p className="text-center text-meta text-muted-foreground">{t.ask.privacy}</p>
    </div>
  );
}

function Bubble({ message, locale }: { message: OttoMessage; locale: Locale }) {
  const t = companionStrings(locale).ask;
  const { isCopied, copy } = useCopy();
  if (message.role === "user") {
    return (
      <div className="flex min-w-0 justify-end">
        <p className="max-w-[80%] min-w-0 rounded-[16px_16px_4px_16px] bg-primary px-4 py-2.5 text-desc whitespace-pre-wrap wrap-anywhere text-primary-foreground">
          <span className="sr-only">{t.you}: </span>
          {message.text}
        </p>
      </div>
    );
  }
  const isWaiting = message.streaming && !message.text;
  const sources = message.streaming ? [] : shownSources(message.sources);
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Mascot mood={message.streaming ? "thinking" : "happy"} className="size-6 shrink-0" />
      <div className="grid min-w-0 flex-1 gap-3">
        <div className="grid min-w-0 gap-3 text-desc wrap-anywhere text-foreground">
          <span className="sr-only">{t.otto}: </span>
          {isWaiting ? <Typing label={t.thinking} /> : <Answer text={message.text} />}
          {message.error && <p className="text-destructive">{t.errors[message.error]}</p>}
        </div>
        {sources.length > 0 && <Sources sources={sources} label={t.sourcesCount(sources.length)} proLabel={t.pro} />}
        {!message.streaming && message.text && !message.error && (
          <button type="button" onClick={() => void copy(plainText(message.text, window.location.origin))} className="-ml-2 inline-flex h-7 w-fit cursor-pointer items-center gap-1.5 rounded-[6px] px-2 text-meta text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground">
            {isCopied ? <Check className="size-3.5" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
            {isCopied ? t.copied : t.copy}
          </button>
        )}
      </div>
    </div>
  );
}

// Ba chấm chờ chữ đầu tiên (giảm chuyển động: đứng yên, globals.css .otto-typing).
function Typing({ label }: { label: string }) {
  return (
    <span role="status" aria-label={label} className="otto-typing flex h-[22px] items-center gap-1">
      <span />
      <span />
      <span />
    </span>
  );
}

// Nguồn gập sẵn: "Nguồn · 2"; mở ra mỗi dòng là tên câu hỏi (cắt) + chủ đề, chữ mono 12px.
function Sources({ sources, label, proLabel }: { sources: OttoSource[]; label: string; proLabel: string }) {
  return (
    <details className="group min-w-0">
      <summary className="-ml-2 inline-flex h-7 cursor-pointer list-none items-center gap-1 rounded-[6px] px-2 text-meta font-medium text-muted-foreground transition-colors select-none hover:bg-item-hover hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-3.5 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
        {label}
      </summary>
      <ul className="mt-1 grid min-w-0 border-l border-border pl-3">
        {sources.map((source) => (
          <li key={source.href} className="min-w-0">
            <Link href={source.href} title={source.title} className="flex h-8 min-w-0 items-center gap-2 font-mono text-meta text-foreground hover:underline">
              {source.locked && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label={proLabel} />}
              <span className="min-w-0 flex-1 truncate">{source.title}</span>
              <span className="shrink-0 text-muted-foreground">{sourceTopic(source.href)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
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
          <ul key={index} className="grid min-w-0 list-disc gap-1.5 pl-5 marker:text-muted-foreground">
            {block.items.map((item, i) => (
              <li key={i} className="pl-1">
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
            <code className="rounded-[4px] bg-muted px-1 py-0.5 font-mono text-[0.857em] wrap-anywhere">{item.text}</code>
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
