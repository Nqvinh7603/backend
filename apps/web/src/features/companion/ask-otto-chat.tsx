"use client";

import { ArrowLeft, ArrowUp, Check, Copy, Lock, Trash2, X } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import {
  addMessage,
  blocks,
  clearChat,
  createSseParser,
  errorKey,
  getChat,
  historyFor,
  type Inline,
  MAX_QUESTION,
  type OttoDone,
  type OttoMessage,
  type OttoSource,
  type OttoStatus,
  outcomeError,
  plainText,
  remaining,
  setStatus,
  subscribeChat,
  updateMessage,
} from "./ask-otto";
import { companionStrings } from "./strings";

// Khung chat "Hỏi Otto" trong bảng của Otto (máy tính: trong popover; điện thoại: tấm che toàn màn hình). Enter gửi,
// Shift+Enter xuống dòng; danh sách tin là role="log" để trình đọc màn hình đọc câu trả lời khi xong.

const EMPTY = { messages: [] as OttoMessage[], status: null as OttoStatus | null };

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

export function AskOttoChat({ locale, onBack, onClose, className }: { locale: Locale; onBack?: () => void; onClose: () => void; className?: string }) {
  const t = companionStrings(locale).ask;
  const { user, isLoading } = useCurrentUser();
  const { messages, status } = useChat();
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isBusy = messages.some((m) => m.streaming);
  const left = status ? remaining(status.used, status.limit) : null;
  const isOut = left === 0;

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

  function submit(text: string) {
    const question = text.trim();
    if (!question || question.length > MAX_QUESTION || isBusy || isOut) return;
    setDraft("");
    void askOtto(question, locale);
  }

  const signInHref = `${localePath(locale, "/login/")}?next=${encodeURIComponent(typeof window === "undefined" ? localePath(locale, "/") : window.location.pathname)}`;

  return (
    <div className={cn("flex min-h-0 w-full min-w-0 flex-col", className)}>
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border px-2">
        {onBack && (
          <button type="button" onClick={onBack} aria-label={t.back} title={t.back} className="flex size-8 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
        )}
        <h2 className="flex-1 px-1 text-item text-foreground">{t.title}</h2>
        {messages.length > 0 && (
          <button type="button" onClick={clearChat} disabled={isBusy} aria-label={t.clear} title={t.clear} className="flex size-8 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50">
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={onClose} aria-label={companionStrings(locale).close} className="flex size-8 cursor-pointer items-center justify-center text-muted-foreground hover:bg-item-hover hover:text-foreground">
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div ref={listRef} role="log" aria-live="polite" aria-busy={isBusy} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="grid gap-2">
            <p className="text-desc text-muted-foreground">{t.lead}</p>
            {user && (
              <div className="flex flex-col items-start gap-1.5">
                {t.examples.map((example) => (
                  <button key={example} type="button" onClick={() => submit(example)} disabled={isOut} className="max-w-full cursor-pointer border border-border px-2.5 py-1.5 text-left text-desc wrap-anywhere text-foreground hover:bg-item-hover disabled:cursor-not-allowed disabled:opacity-50">
                    {example}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((message) => (
          <Bubble key={message.id} message={message} locale={locale} />
        ))}
      </div>

      <div className="shrink-0 border-t border-border p-3">
        {!user && !isLoading ? (
          <div className="grid gap-2">
            <p className="text-desc text-foreground">{t.signIn}</p>
            <Link href={signInHref} onClick={onClose} className="inline-flex h-9 w-fit items-center bg-primary px-3 text-ui font-medium text-primary-foreground hover:bg-primary/90">
              {t.signInAction}
            </Link>
          </div>
        ) : isOut ? (
          <div className="grid gap-2">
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
            <div className="flex items-end gap-2">
              <label htmlFor="ask-otto-input" className="sr-only">
                {t.title}
              </label>
              <textarea
                id="ask-otto-input"
                ref={inputRef}
                value={draft}
                maxLength={MAX_QUESTION}
                rows={2}
                placeholder={t.placeholder}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    submit(draft);
                  }
                }}
                className="min-h-14 min-w-0 flex-1 resize-none border border-input bg-background px-2.5 py-2 text-ui text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              />
              <button type="submit" disabled={isBusy || !draft.trim()} aria-label={t.send} title={t.send} className="flex size-9 shrink-0 cursor-pointer items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50">
                <ArrowUp className="size-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-meta text-muted-foreground">
              <span>{status && left !== null ? t.remaining(left, status.limit) : " "}</span>
              <span className="tabular-nums">{t.count(draft.length)}</span>
            </div>
          </form>
        )}
        <p className="mt-2 text-meta text-muted-foreground">{t.privacy}</p>
      </div>
    </div>
  );
}

function Bubble({ message, locale }: { message: OttoMessage; locale: Locale }) {
  const t = companionStrings(locale).ask;
  const { isCopied, copy } = useCopy();
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] min-w-0 bg-primary px-3 py-2 text-desc whitespace-pre-wrap wrap-anywhere text-primary-foreground">
          <span className="sr-only">{t.you}: </span>
          {message.text}
        </p>
      </div>
    );
  }
  const isWaiting = message.streaming && !message.text;
  return (
    <div className="grid max-w-[92%] min-w-0 gap-2">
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
