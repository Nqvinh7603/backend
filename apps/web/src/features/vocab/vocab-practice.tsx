"use client";

import { Check, CloudCheck, CloudOff, HardDrive, Layers, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { BOX_DAYS, buildQueue, isDue } from "@/features/progress/leitner";
import { gradeCard, logActivity } from "@/features/progress/store";
import { refreshNow, useHydrated, useNow, useProgress, useSyncStatus } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { intlLocale } from "@/lib/format";
import { useUrlParams } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { vocabCardId } from "./ids";
import { InlineText } from "./inline-text";
import { meaningLine, type VocabTerm } from "./parse";
import { stagesOf, type StageOption } from "./stage-option";
import { vocabStrings, type VocabStrings } from "./strings";
import { useVocabData } from "./use-vocab-data";
import { ALL_STAGES, SourceLine, StageSelect, VocabError, VocabSkeleton } from "./vocab-controls";

// Ôn thuật ngữ theo hộp Leitner, cùng kho tiến độ với Ôn lại của Phỏng vấn (khoá "vocab-<term>"): khách lưu trong máy,
// thành viên đồng bộ lên tài khoản như mọi tiến độ khác.
const SESSION_SIZE = 20;

type Card = VocabTerm & { cardId: string };
type Session = { queue: Card[]; index: number; missed: Card[]; known: number; isPractice: boolean; isRevealed: boolean };

export function VocabPractice({ locale, stages }: { locale: Locale; stages: StageOption[] }) {
  const text = vocabStrings(locale);
  const { data, isError, retry } = useVocabData(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  // Chặng trong URL (?stage=), cùng khoá với Thuật ngữ / Câu mẫu.
  const [params, setParams] = useUrlParams();
  const stage = params.get("stage") || ALL_STAGES;
  const setStage = (value: string) => setParams({ stage: value }, "push", { stage: ALL_STAGES });
  const [session, setSession] = useState<Session | null>(null);

  // Thẻ mới theo độ phổ biến (số bài dùng thuật ngữ), rồi theo thứ tự chữ cái.
  const cards = useMemo<Card[]>(
    () =>
      (data?.terms ?? [])
        .filter((term) => stage === ALL_STAGES || stagesOf(term).includes(stage))
        .map((term, index) => ({ term, index }))
        .sort((a, b) => b.term.posts.length - a.term.posts.length || a.index - b.index)
        .map(({ term }) => ({ ...term, cardId: vocabCardId(term.id) })),
    [data, stage],
  );
  const counts = useMemo(() => {
    let unseen = 0;
    let due = 0;
    let learning = 0;
    for (const card of cards) {
      const schedule = store.cards?.[card.cardId];
      if (!schedule) unseen++;
      else if (isDue(schedule, now)) due++;
      else learning++;
    }
    return { unseen, due, learning };
  }, [cards, store.cards, now]);

  const start = useCallback(() => {
    const time = refreshNow();
    const queue = buildQueue(
      cards.map((card) => ({ ...card, id: card.cardId })),
      store.cards,
      time,
      SESSION_SIZE,
    );
    setSession({ queue, index: 0, missed: [], known: 0, isPractice: false, isRevealed: false });
    window.scrollTo({ top: 0 });
  }, [cards, store.cards]);

  if (isError) return <VocabError text={text} onRetry={retry} />;
  if (!data) return <VocabSkeleton label={text.loading} rows={4} />;

  if (session) {
    return (
      <SessionView
        locale={locale}
        text={text}
        titles={data.posts}
        session={session}
        setSession={setSession}
        onExit={() => {
          refreshNow();
          setSession(null);
        }}
        onRestart={start}
      />
    );
  }

  const startCount = Math.min(SESSION_SIZE, counts.due + counts.unseen);
  const stats = [
    { label: text.practice.due, value: counts.due, isAccent: counts.due > 0 },
    { label: text.practice.unseen, value: counts.unseen },
    { label: text.practice.learning, value: counts.learning },
  ];

  return (
    <div className="mt-6">
      <p className="text-desc text-muted-foreground">{text.practice.lead}</p>
      <section className="mt-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-label={text.tabs.practice}>
        <StageSelect text={text} value={stage} onChange={setStage} stages={stages} />
        <dl className="mt-5 grid grid-cols-3 divide-x divide-border border-y border-border">
          {stats.map((stat) => (
            <div key={stat.label} className="px-3 py-3 first:pl-0">
              <dt className="text-caption text-muted-foreground">{stat.label}</dt>
              <dd className={cn("text-stat tabular-nums", stat.isAccent ? "text-primary" : "text-foreground")}>{isHydrated ? stat.value.toLocaleString(intlLocale(locale)) : "–"}</dd>
            </div>
          ))}
        </dl>
        <Button size="lg" className="mt-5 h-12 w-full text-lead font-semibold" disabled={!isHydrated || startCount === 0} onClick={start}>
          <Layers className="size-5" />
          {text.practice.start(startCount)}
        </Button>
        {isHydrated && startCount === 0 ? <p className="mt-3 text-ui text-muted-foreground">{text.practice.nothing}</p> : <p className="mt-3 text-meta text-muted-foreground">{text.practice.order}</p>}
        <SyncLine text={text} className="mt-4 border-t border-border pt-4" />
      </section>
    </div>
  );
}

function SyncLine({ text, className }: { text: VocabStrings; className?: string }) {
  const status = useSyncStatus();
  const isHydrated = useHydrated();
  if (!isHydrated) return null;
  const Icon = { local: HardDrive, syncing: LoaderCircle, synced: CloudCheck, error: CloudOff }[status];
  return (
    <p className={cn("flex items-start gap-2 text-meta text-muted-foreground", className)} role="status">
      <Icon className={cn("mt-0.5 size-3.5 shrink-0", status === "syncing" && "animate-spin motion-reduce:animate-none", status === "synced" && "text-success", status === "error" && "text-warning")} />
      {text.sync[status]}
    </p>
  );
}

function isTypingTarget(target: EventTarget | null) {
  return target instanceof Element && Boolean(target.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu]"));
}

function SessionView({ locale, text, titles, session, setSession, onExit, onRestart }: { locale: Locale; text: VocabStrings; titles: Record<string, string>; session: Session; setSession: (session: Session) => void; onExit: () => void; onRestart: () => void }) {
  const current = session.queue[session.index];
  const total = session.queue.length;
  const t = text.practice;
  const schedule = useProgress().cards?.[current?.cardId ?? ""];

  const reveal = useCallback(() => setSession({ ...session, isRevealed: true }), [session, setSession]);
  const grade = useCallback(
    (remembered: boolean) => {
      if (!current) return;
      if (session.isPractice) logActivity("cards");
      else gradeCard(current.cardId, remembered);
      setSession({ ...session, index: session.index + 1, isRevealed: false, known: session.known + (remembered ? 1 : 0), missed: remembered ? session.missed : [...session.missed, current] });
    },
    [current, session, setSession],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (event.key === "Escape") return onExit();
      if (!current) return;
      if (!session.isRevealed && (event.key === " " || event.key === "Enter")) {
        event.preventDefault();
        reveal();
      } else if (session.isRevealed && event.key === "1") grade(false);
      else if (session.isRevealed && event.key === "2") grade(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [current, session.isRevealed, reveal, grade, onExit]);

  return (
    <div className="mx-auto mt-6 max-w-[40rem]">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" className="-ml-2 px-2.5" onClick={onExit}>
          <X className="size-4" />
          {t.exit}
        </Button>
        <Progress value={total ? (Math.min(session.index, total) / total) * 100 : 0} className="h-1 flex-1" aria-label={t.progress(session.index, total)} />
        <span className="w-12 text-right text-ui font-medium text-muted-foreground tabular-nums">{t.progress(Math.min(session.index, total), total)}</span>
      </div>

      {current ? (
        <article className="mt-5 rounded-2xl border border-border bg-card p-5 sm:p-7" aria-live="polite">
          <p className="text-meta text-muted-foreground">{schedule ? t.boxOf(Math.min(schedule.box, BOX_DAYS.length), BOX_DAYS.length) : t.newCard}</p>
          <h2 className="mt-1 text-heading break-words text-foreground sm:text-title-sm" lang="en">
            {current.term}
          </h2>
          {current.ipa && <p className="mt-1 text-ui text-muted-foreground">{current.ipa}</p>}
          {session.isRevealed ? (
            <>
              <div className="mt-5 border-t border-border pt-5">
                <p className="text-lead text-foreground">
                  <InlineText text={meaningLine(current)} />
                </p>
                {current.examples.slice(0, 2).map((example) => (
                  <p key={example} className="mt-2 text-desc text-muted-foreground" lang="en">
                    <InlineText text={example} />
                  </p>
                ))}
                <SourceLine locale={locale} text={text} posts={current.posts} titles={titles} className="mt-3" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Button variant="outline" size="lg" className="h-12 text-lead font-semibold" onClick={() => grade(false)}>
                  <RotateCcw className="size-4" />
                  {t.forgot}
                  <Kbd>1</Kbd>
                </Button>
                <Button size="lg" className="h-12 text-lead font-semibold" onClick={() => grade(true)}>
                  <Check className="size-4" />
                  {t.gotIt}
                  <Kbd inverted>2</Kbd>
                </Button>
              </div>
            </>
          ) : (
            <Button size="lg" className="mt-7 h-12 w-full text-base font-semibold" onClick={reveal} autoFocus>
              {t.reveal}
              <Kbd inverted>Space</Kbd>
            </Button>
          )}
        </article>
      ) : (
        <section className="mt-5 rounded-2xl border border-border bg-card p-6 sm:p-7" aria-labelledby="vocab-finished">
          <h2 id="vocab-finished" className="text-heading text-foreground">
            {t.finished}
          </h2>
          <p className="mt-2 text-title text-primary tabular-nums">{t.score(session.known, total)}</p>
          {session.isPractice && <p className="mt-2 text-ui text-muted-foreground">{t.practiceDone}</p>}
          {session.missed.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <h3 className="text-ui font-bold text-foreground">{t.missedTitle}</h3>
              <ul className="mt-2 divide-y divide-border border-y border-border">
                {session.missed.map((card) => (
                  <li key={card.cardId} className="py-2 text-ui leading-6">
                    <span className="font-semibold text-foreground" lang="en">
                      {card.term}
                    </span>
                    <span className="text-muted-foreground"> – {card.meanings[0]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            {session.missed.length > 0 && (
              <Button size="lg" className="h-11 font-semibold" onClick={() => setSession({ queue: session.missed, index: 0, missed: [], known: 0, isPractice: true, isRevealed: false })} autoFocus>
                <RotateCcw className="size-4" />
                {t.retry(session.missed.length)}
              </Button>
            )}
            <Button size="lg" variant={session.missed.length ? "outline" : "default"} className="h-11 font-semibold" onClick={onRestart} autoFocus={!session.missed.length}>
              <Layers className="size-4" />
              {t.again}
            </Button>
            <Button size="lg" variant="ghost" className="h-11" onClick={onExit}>
              {t.back}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function Kbd({ children, inverted }: { children: string; inverted?: boolean }) {
  return <kbd className={cn("ml-1 hidden rounded-md px-1.5 py-0.5 font-sans text-meta font-medium sm:inline", inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted text-muted-foreground")}>{children}</kbd>;
}

