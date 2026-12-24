"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { OptionSelect } from "@/components/ui/option-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { TweenNumber } from "@/components/ui/tween-number";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { groupTopicOptions } from "@/features/interview/groups";
import { ResultShareDialog } from "@/features/share/result-share-dialog";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { GradeDiff } from "./grade-diff";
import { aiInterviewStrings, type AiInterviewStrings } from "./strings";
import { weakestTopics, type Grade, type HistoryRow, type Item, type Session, type Status } from "./model";

type Topic = { id: string; title: string };

const SELECT = "sm:w-60";

export function errorText(t: AiInterviewStrings, cause: unknown) {
  if (cause instanceof ApiError && cause.code && t.errors[cause.code]) return t.errors[cause.code];
  if (cause instanceof ApiError && cause.status === 400) return cause.message;
  return t.errors.generic;
}

// Phỏng vấn thử với AI chấm: chọn cấp độ + chủ đề → từng câu (gõ, gửi, xem chấm, câu nối tiếp) → tổng kết. Lượt chấm còn
// lại luôn hiện ở đầu; hết lượt thì mời lên gói cao hơn (Free → Pro, Pro → Max). Khách: mời đăng nhập.
export function AiInterviewScreen({ locale, topics }: { locale: Locale; topics: Topic[] }) {
  const t = aiInterviewStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const enabled = user?.features?.aiInterview === true;
  const [status, setStatus] = useState<Status | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [level, setLevel] = useState("");
  const [topic, setTopic] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showSummary, setShowSummary] = useState(false);

  const refresh = useCallback(() => {
    api<Status>("/ai-interview/status").then(setStatus, (cause: unknown) => setError(errorText(t, cause)));
    api<HistoryRow[]>("/ai-interview/sessions").then(setHistory, () => undefined);
  }, [t]);

  useEffect(() => {
    if (enabled) refresh();
  }, [enabled, refresh]);

  if (isLoading) return <ScreenSkeleton label={t.loading} />;
  if (!user) {
    return (
      <div className="mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-card p-5">
        <p className="text-ui text-foreground">{t.signIn}</p>
        <Button asChild>
          <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/interview/ai/"))}`}>{t.signInAction}</Link>
        </Button>
      </div>
    );
  }
  if (!enabled) return <p className="mt-8 text-ui text-muted-foreground">{t.unavailable}</p>;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const created = await api<Session>("/ai-interview/sessions", { method: "POST", body: { lang: locale, level: level || null, topic: topic || null } });
      setSession(created);
      setShowSummary(false);
    } catch (cause) {
      setError(errorText(t, cause));
    } finally {
      setBusy(false);
      refresh();
    }
  }

  async function open(id: string) {
    setError(null);
    try {
      const loaded = await api<Session>(`/ai-interview/sessions/${id}`);
      setSession(loaded);
      setShowSummary(loaded.items.every((item) => item.grade));
    } catch (cause) {
      setError(errorText(t, cause));
    }
  }

  async function remove(id: string) {
    try {
      await api<void>(`/ai-interview/sessions/${id}`, { method: "DELETE" });
      if (session?.id === id) setSession(null);
      refresh();
    } catch (cause) {
      setError(errorText(t, cause));
    }
  }

  function updateItem(item: Item) {
    setSession((current) => (current ? { ...current, items: current.items.map((each) => (each.position === item.position ? item : each)) } : current));
    refresh();
  }

  const left = status ? Math.max(0, status.answersLimit - status.answersUsed) : 0;
  const exhausted = Boolean(status && left === 0);

  return (
    <div className="mt-6 grid gap-8">
      {status && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-ui">
          <span className="font-semibold text-foreground">{t.remaining(left, status.answersLimit)}</span>
          <span className="text-muted-foreground">{t.tier[status.tier]}</span>
        </div>
      )}
      {status && (status.paused || !status.configured) && <Notice>{status.paused ? t.errors.ai_paused : t.errors.ai_not_configured}</Notice>}
      {exhausted && status && status.tier !== "MAX" && <Upsell locale={locale} t={t} tier={status.tier} />}
      {error && (
        <p role="alert" className="text-ui text-destructive">
          {error}
        </p>
      )}

      {session && !showSummary && (
        <SessionView locale={locale} t={t} session={session} tier={status?.tier ?? "FREE"} maxChars={status?.maxAnswerChars ?? 1500} onItem={updateItem} onError={(message) => setError(message)} onFinish={() => setShowSummary(true)} />
      )}
      {session && showSummary && <Summary locale={locale} t={t} session={session} topics={topics} onNew={() => setSession(null)} />}

      {!session && !status && !error && <ScreenSkeleton label={t.loading} bare />}
      {!session && status && (
        <section className="grid gap-4 rounded-2xl border border-border bg-card p-5">
          <div className="flex flex-wrap gap-4">
            <div className="grid w-full gap-1 sm:w-auto">
              <label htmlFor="ai-interview-level" className="text-meta text-muted-foreground">
                {t.level}
              </label>
              <OptionSelect id="ai-interview-level" className={SELECT} value={level} onValueChange={setLevel} options={[{ value: "", label: t.anyLevel }, ...["junior", "mid", "senior"].map((key) => ({ value: key, label: t.levels[key] }))]} />
            </div>
            <div className="grid w-full gap-1 sm:w-auto">
              <label htmlFor="ai-interview-topic" className="text-meta text-muted-foreground">
                {t.topic}
              </label>
              <OptionSelect id="ai-interview-topic" className={SELECT} value={topic} onValueChange={setTopic} options={[{ value: "", label: t.anyTopic }]} groups={groupTopicOptions(topics, locale)} />
            </div>
          </div>
          <p className="text-meta text-muted-foreground">{t.questionsPerSession(status.questions)}</p>
          <div>
            <Button type="button" onClick={() => void start()} disabled={busy || exhausted || status.paused || !status.configured}>
              {t.start}
            </Button>
          </div>
          <p className="text-meta text-muted-foreground">{t.privacy}</p>
        </section>
      )}

      {history.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-ui font-semibold text-foreground">{t.history}</h2>
          <ul className="grid overflow-clip rounded-2xl border border-border bg-card">
            {history.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 last:border-b-0">
                <span className="flex min-w-0 flex-wrap gap-x-3 text-ui text-foreground">
                  <span className="tabular-nums">{new Date(row.createdAt).toLocaleString(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
                  {row.topic && <span>{topics.find((each) => each.id === row.topic)?.title ?? row.topic}</span>}
                  <span className="text-muted-foreground tabular-nums">{t.historyRow(row.answered, row.questions, row.average)}</span>
                </span>
                <span className="flex gap-1">
                  <Button type="button" size="sm" variant="ghost" onClick={() => void open(row.id)}>
                    {t.open}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => void remove(row.id)}>
                    {t.delete}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return <p className="border border-border bg-muted px-4 py-3 text-ui text-foreground">{children}</p>;
}

function Upsell({ locale, t, tier }: { locale: Locale; t: AiInterviewStrings; tier: string }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-primary/40 bg-card p-4">
      <p className="text-ui text-foreground">{tier === "FREE" ? t.upsellFree : t.upsellPro}</p>
      <Button asChild size="sm">
        <Link href={`${localePath(locale, "/pro/")}?ref=ai-interview`}>{t.upsellAction}</Link>
      </Button>
    </div>
  );
}

function SessionView({ locale, t, session, tier, maxChars, onItem, onError, onFinish }: { locale: Locale; t: AiInterviewStrings; session: Session; tier: string; maxChars: number; onItem: (item: Item) => void; onError: (message: string | null) => void; onFinish: () => void }) {
  const firstOpen = session.items.findIndex((item) => !item.grade);
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const item = session.items[index];
  const isLast = index === session.items.length - 1;
  return (
    <section className="grid gap-4" aria-label={t.question(index + 1, session.items.length)}>
      <p className="text-meta font-semibold text-muted-foreground">{t.question(index + 1, session.items.length)}</p>
      <h2 className="text-subhead text-foreground">{item.title}</h2>
      {!item.grade ? (
        <AnswerBox key={`a-${item.position}`} t={t} maxChars={maxChars} onSubmit={async (answer) => onItem(await api<Item>(`/ai-interview/sessions/${session.id}/items/${item.position}/answer`, { method: "POST", body: { answer } }))} onError={onError} />
      ) : (
        <>
          <p className="whitespace-pre-wrap border-l-2 border-border pl-3 text-ui text-muted-foreground">{item.answer}</p>
          <GradeView t={t} grade={item.grade} />
          {item.grade.followUp && (
            <div className="grid gap-3 rounded-2xl border border-border bg-card p-4">
              <p className="text-ui font-semibold text-foreground">
                {t.followUp}: <span className="font-normal">{item.grade.followUp}</span>
              </p>
              {item.followGrade ? (
                <>
                  <p className="whitespace-pre-wrap border-l-2 border-border pl-3 text-ui text-muted-foreground">{item.followAnswer}</p>
                  <GradeView t={t} grade={item.followGrade} compact />
                </>
              ) : tier === "FREE" ? (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-ui text-muted-foreground">{t.followUpPro}</p>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`${localePath(locale, "/pro/")}?ref=ai-interview`}>{t.upsellAction}</Link>
                  </Button>
                </div>
              ) : (
                <AnswerBox key={`f-${item.position}`} t={t} maxChars={maxChars} label={t.followUpAnswer} onSubmit={async (answer) => onItem(await api<Item>(`/ai-interview/sessions/${session.id}/items/${item.position}/follow-up`, { method: "POST", body: { answer } }))} onError={onError} />
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!isLast && (
              <Button type="button" onClick={() => setIndex(index + 1)}>
                {t.next}
              </Button>
            )}
            <Button type="button" variant={isLast ? "default" : "outline"} onClick={() => void api(`/ai-interview/sessions/${session.id}/finish`, { method: "POST" }).finally(onFinish)}>
              {t.finish}
            </Button>
            <ResultShareDialog key={`s-${item.position}`} locale={locale} source={{ kind: "ai_grade", session: session.id, position: item.position }} className="h-9" />
          </div>
        </>
      )}
    </section>
  );
}

export function AnswerBox({ t, maxChars, label, rows = 7, onSubmit, onError }: { t: AiInterviewStrings; maxChars: number; label?: string; rows?: number; onSubmit: (answer: string) => Promise<void>; onError: (message: string | null) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    onError(null);
    try {
      await onSubmit(text.trim());
    } catch (cause) {
      onError(errorText(t, cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-2">
      <Textarea aria-label={label ?? t.placeholder} placeholder={t.placeholder} value={text} maxLength={maxChars} rows={rows} onChange={(event) => setText(event.target.value)} disabled={busy} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-meta text-muted-foreground tabular-nums">{t.chars(text.length, maxChars)}</span>
        <Button type="button" onClick={() => void submit()} disabled={busy || text.trim().length < 2}>
          {busy ? t.grading : (label ?? t.submit)}
        </Button>
      </div>
    </div>
  );
}

export function GradeView({ t, grade, compact }: { t: AiInterviewStrings; grade: Grade; compact?: boolean }) {
  return (
    <div className="grid gap-3">
      <p className="flex items-center gap-3">
        <TweenNumber value={grade.score} format={(value) => t.score(Number.isInteger(grade.score) ? Math.round(value) : Math.round(value * 10) / 10)} className="text-2xl font-semibold text-foreground" />
        <span className={cn("reveal text-ui font-semibold", grade.passed ? "text-primary" : "text-destructive")} style={{ animationDelay: "480ms" }}>{grade.passed ? t.passed : t.failed}</span>
      </p>
      <GradeDiff covered={grade.covered} missing={grade.missing} labels={{ covered: t.covered, missing: t.missing }} animate={!compact} />
      <List title={t.mistakes} items={grade.mistakes} />
      {grade.betterAnswer && (
        <div className={cn("grid gap-1", !compact && "rounded-2xl border border-border bg-card p-4")}>
          <p className="text-meta font-semibold text-muted-foreground">{t.better}</p>
          <p className="whitespace-pre-wrap text-ui text-foreground">{grade.betterAnswer}</p>
        </div>
      )}
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid gap-1">
      <p className="text-meta font-semibold text-muted-foreground">{title}</p>
      <ul className="grid list-disc gap-0.5 pl-5 text-ui text-foreground">
        {items.map((each) => (
          <li key={each}>{each}</li>
        ))}
      </ul>
    </div>
  );
}

function Summary({ locale, t, session, topics, onNew }: { locale: Locale; t: AiInterviewStrings; session: Session; topics: Topic[]; onNew: () => void }) {
  const graded = session.items.filter((item) => item.grade);
  const average = graded.length ? (graded.reduce((sum, item) => sum + (item.grade?.score ?? 0), 0) / graded.length).toFixed(1) : "0";
  const weak = weakestTopics(session.items);
  return (
    <section className="grid gap-4 rounded-2xl border border-border bg-card p-5" aria-label={t.summary}>
      <h2 className="text-subhead text-foreground">{t.summary}</h2>
      <p className="text-ui font-semibold text-foreground">{t.average(average)}</p>
      <ul className="grid gap-1">
        {session.items.map((item) => (
          <li key={item.position} className="flex flex-wrap items-center justify-between gap-2 text-ui">
            <span className="min-w-0 text-foreground">{item.title}</span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums text-muted-foreground">{item.grade ? t.score(item.grade.score) : "—"}</span>
              <Link className="font-semibold text-primary hover:underline" href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)}>
                {t.review}
              </Link>
            </span>
          </li>
        ))}
      </ul>
      {weak.length > 0 && (
        <p className="text-ui text-foreground">
          {t.weakest}:{" "}
          {weak.map((id, i) => (
            <span key={id}>
              {i > 0 && ", "}
              <Link className="text-primary hover:underline" href={localePath(locale, `/interview/${id}/`)}>
                {topics.find((each) => each.id === id)?.title ?? id}
              </Link>
            </span>
          ))}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onNew}>
          {t.newSession}
        </Button>
        <Button asChild variant="outline">
          <Link href={localePath(locale, "/me/plan/")}>{t.planCta}</Link>
        </Button>
      </div>
    </section>
  );
}

// Khung chờ: dòng hạn mức, thẻ chọn level / chủ đề và hai dòng lịch sử, cùng dáng với màn thật (không spinner, không nhảy).
function ScreenSkeleton({ label, bare }: { label: string; bare?: boolean }) {
  const body = (
    <>
      <Skeleton className="h-5 w-56" />
      <div className="grid gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap gap-4">
          <Skeleton className="h-14 w-40" />
          <Skeleton className="h-14 w-48" />
        </div>
        <Skeleton className="h-4 w-44" />
        <Skeleton className="h-10 w-32" />
      </div>
      <div className="grid gap-2">
        <Skeleton className="h-5 w-24" />
        <div className="grid overflow-clip rounded-2xl border border-border bg-card">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 last:border-b-0">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-8 w-24" />
            </div>
          ))}
        </div>
      </div>
    </>
  );
  return (
    <div role="status" aria-label={label} className={cn("grid gap-8", !bare && "mt-6")}>
      {body}
    </div>
  );
}
