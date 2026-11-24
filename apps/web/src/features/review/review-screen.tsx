"use client";

import { ArrowRight, Check, CloudCheck, CloudOff, HardDrive, Layers, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { PageBody, PageHeader } from "@/components/page-header";
import { BOX_DAYS, buildQueue } from "@/features/progress/leitner";
import { dayLog, gradeCard, logActivity, streak } from "@/features/progress/store";
import { refreshNow, useHydrated, useNow, useProgress, useSyncStatus } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AnswerBody, FilterSelect, isTypingTarget, kindTone, Segmented, useAnswer, usePrefetchAnswer } from "./card-parts";
import { CARD_KINDS, postHref, type AreaOption, type CardKind, type CardLevel, type DeckCard, type ReviewDeck } from "./deck";
import { reviewStrings, type ReviewStrings } from "./strings";

const SESSION_SIZE = 20;
const card = "border border-border bg-card";

const noopSubscribe = () => () => {};

type Filters = { kind: "all" | CardKind; level: "all" | CardLevel; area: string; post: string };
type Session = { queue: DeckCard[]; index: number; missed: DeckCard[]; known: number; isPractice: boolean; isRevealed: boolean };

export function ReviewScreen({ locale, deck, areas }: { locale: Locale; deck: ReviewDeck; areas: AreaOption[] }) {
  const text = reviewStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const [chosen, setChosen] = useState<Partial<Filters>>({});
  const [session, setSession] = useState<Session | null>(null);
  const now = useNow();
  // Lọc từ link ngoài: /review/?post=slug (nút "Ôn N thẻ" trong bài) hoặc ?kind=interview. Người dùng chọn lại thì lựa chọn đó thắng.
  const search = useSyncExternalStore(noopSubscribe, () => window.location.search, () => "");
  const filters = useMemo<Filters>(() => {
    const params = new URLSearchParams(search);
    const kind = params.get("kind") ?? "";
    const post = params.get("post") ?? "";
    const fromUrl: Filters = { kind: (CARD_KINDS as readonly string[]).includes(kind) ? (kind as CardKind) : "all", level: "all", area: "all", post: deck.postTitles[post] ? post : "" };
    return { ...fromUrl, ...chosen };
  }, [search, chosen, deck.postTitles]);
  const setFilters = (next: Filters) => setChosen(next);

  const matching = useMemo(
    () =>
      deck.cards.filter(
        (item) =>
          (filters.kind === "all" || item.kind === filters.kind) &&
          (filters.level === "all" || item.level === filters.level) &&
          (filters.area === "all" || item.area === filters.area) &&
          (!filters.post || item.slug === filters.post),
      ),
    [deck.cards, filters],
  );

  const stats = useMemo(() => {
    let due = 0;
    let unseen = 0;
    for (const item of matching) {
      const schedule = store.cards?.[item.id];
      if (!schedule) unseen++;
      else if (schedule.due <= now) due++;
    }
    return { due, unseen, learning: matching.length - due - unseen };
  }, [matching, store.cards, now]);

  // Chồng thẻ theo hộp Leitner (chỉ để hiển thị; lịch ôn vẫn do leitner.ts quyết).
  const piles = useMemo<Pile[]>(() => {
    const list: Pile[] = [{ key: "new", label: text.unseen, total: 0, due: 0 }, ...BOX_DAYS.map((days, index) => ({ key: `box-${index + 1}`, label: text.box(days), total: 0, due: 0 }))];
    for (const item of matching) {
      const schedule = store.cards?.[item.id];
      const pile = schedule ? list[Math.min(Math.max(schedule.box, 1), BOX_DAYS.length)] : list[0];
      pile.total++;
      if (schedule && schedule.due <= now) pile.due++;
    }
    return list;
  }, [matching, store.cards, now, text]);

  const start = useCallback(() => {
    const time = refreshNow();
    const queue = buildQueue(matching, store.cards, time, SESSION_SIZE);
    setSession({ queue, index: 0, missed: [], known: 0, isPractice: false, isRevealed: false });
    window.scrollTo({ top: 0 });
  }, [matching, store.cards]);

  if (session) {
    return (
      <SessionView
        locale={locale}
        text={text}
        deck={deck}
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

  const startCount = Math.min(SESSION_SIZE, stats.due + stats.unseen);
  const today = dayLog(store, 0, now);
  const days = streak(store, now);

  return (
    <PageBody className="max-w-[1100px]">
      <PageHeader title={text.title} lead={text.body} />

      <div className="mt-8 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Segmented label={text.kind} value={filters.kind} options={(["all", ...CARD_KINDS] as const).map((value) => ({ value, label: text.kinds[value] }))} onChange={(kind) => setFilters({ ...filters, kind })} className="max-sm:hidden lg:w-fit" />
        {/* Màn hẹp: năm loại thẻ không vừa một hàng, nên thành ô chọn có nhãn. */}
        <FilterSelect label={text.kind} prefix={text.kind} value={filters.kind} options={(["all", ...CARD_KINDS] as const).map((value) => ({ value, label: text.kinds[value] }))} onChange={(kind) => setFilters({ ...filters, kind: kind as Filters["kind"] })} className="sm:hidden" />
        <div className="flex flex-col gap-3 sm:flex-row">
          <FilterSelect label={text.level} value={filters.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setFilters({ ...filters, level: level as Filters["level"] })} className="sm:w-40" />
          <FilterSelect label={text.area} value={filters.area} options={[{ value: "all", label: text.allAreas }, ...areas.map((area) => ({ value: area.id, label: area.label }))]} onChange={(area) => setFilters({ ...filters, area })} />
        </div>
      </div>
      {filters.post && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-foreground">
          <span className="text-muted-foreground">{text.fromPost}</span>
          <span className="font-medium">{deck.postTitles[filters.post]}</span>
          <button type="button" className="inline-flex h-9 cursor-pointer items-center gap-1 text-primary hover:underline" onClick={() => setFilters({ ...filters, post: "" })}>
            <X className="size-3.5" />
            {text.clearPost}
          </button>
        </p>
      )}

      <section className="mt-6 grid border border-border bg-card lg:grid-cols-[minmax(0,1fr)_17rem]" aria-labelledby="session-title">
        <div className="min-w-0 p-5 sm:p-6">
          <h2 id="session-title" className="text-[18px] font-semibold text-foreground">
            {text.boxesTitle}
          </h2>
          <p className="mt-1 text-[15px] leading-6 text-muted-foreground">{text.boxesBody}</p>
          <LeitnerBoxes text={text} piles={piles} isHydrated={isHydrated} />
          <Button size="lg" className="mt-6 h-12 w-full text-[16px] font-semibold" disabled={!isHydrated || startCount === 0} onClick={start}>
            <Layers className="size-5" />
            {text.start(startCount)}
          </Button>
          <p className="mt-3 text-[14px] text-muted-foreground">{isHydrated && startCount === 0 ? text.nothing : text.sessionBody(SESSION_SIZE)}</p>
        </div>

        <aside className="border-t border-border p-5 sm:p-6 lg:border-t-0 lg:border-l">
          <h2 className="text-[15px] font-semibold text-foreground">{text.today}</h2>
          <p className="mt-2 text-[36px] leading-10 font-bold text-foreground tabular-nums">{isHydrated ? today.cards : "–"}</p>
          <p className="text-[14px] text-muted-foreground">{text.answeredToday}</p>
          <p className="mt-4 text-[15px] font-medium text-foreground">{text.streak(isHydrated ? days : 0)}</p>
          <SyncLine text={text} className="mt-4 border-t border-border pt-4" />
        </aside>
      </section>
    </PageBody>
  );
}

type Pile = { key: string; label: string; total: number; due: number };

// Năm hộp Leitner và chồng thẻ chưa ôn: cao theo số thẻ (thang căn bậc hai để hộp nhỏ vẫn thấy), phần đến hạn tô màu nhấn.
function LeitnerBoxes({ text, piles, isHydrated }: { text: ReviewStrings; piles: Pile[]; isHydrated: boolean }) {
  const max = Math.max(1, ...piles.map((pile) => pile.total));
  return (
    <ol className="mt-6 grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-6">
      {piles.map((pile, index) => {
        const height = isHydrated && pile.total ? 16 + Math.sqrt(pile.total / max) * 104 : 4;
        const dueShare = pile.total ? pile.due / pile.total : 0;
        return (
          <li key={pile.key} className="flex flex-col">
            <div className="flex h-[120px] items-end">
              <div className="pile-rise relative w-full border border-border-strong bg-background" style={{ height, animationDelay: `${index * 70}ms` }}>
                {dueShare > 0 && <div className="absolute inset-x-0 bottom-0 bg-primary/85" style={{ height: `${dueShare * 100}%` }} />}
              </div>
            </div>
            <p className="mt-2 text-[20px] leading-7 font-bold text-foreground tabular-nums">{isHydrated ? pile.total : "–"}</p>
            <p className="text-[14px] text-muted-foreground">{pile.label}</p>
            {isHydrated && pile.due > 0 && <p className="text-[13px] font-medium text-primary">{text.dueOf(pile.due)}</p>}
          </li>
        );
      })}
    </ol>
  );
}

export function SyncLine({ text, className }: { text: Pick<ReviewStrings, "sync">; className?: string }) {
  const status = useSyncStatus();
  const isHydrated = useHydrated();
  if (!isHydrated) return null;
  const Icon = { local: HardDrive, syncing: LoaderCircle, synced: CloudCheck, error: CloudOff }[status];
  return (
    <p className={cn("flex items-start gap-2 text-xs text-muted-foreground", className)} role="status">
      <Icon className={cn("mt-px size-3.5 shrink-0", status === "syncing" && "animate-spin motion-reduce:animate-none", status === "synced" && "text-success", status === "error" && "text-warning")} />
      {text.sync[status]}
    </p>
  );
}

function SessionView({ locale, text, deck, session, setSession, onExit, onRestart }: { locale: Locale; text: ReviewStrings; deck: ReviewDeck; session: Session; setSession: (session: Session) => void; onExit: () => void; onRestart: () => void }) {
  const current = session.queue[session.index];
  const answer = useAnswer(locale, current);
  usePrefetchAnswer(locale, session.queue[session.index + 1]);
  const total = session.queue.length;

  const reveal = useCallback(() => setSession({ ...session, isRevealed: true }), [session, setSession]);
  const grade = useCallback(
    (remembered: boolean) => {
      if (!current) return;
      if (session.isPractice) logActivity("cards");
      else gradeCard(current.id, remembered);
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
    <div className="px-4 py-6 sm:px-8 lg:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="-ml-2 px-2.5" onClick={onExit}>
            <X className="size-4" />
            {text.exit}
          </Button>
          <Progress value={total ? (Math.min(session.index, total) / total) * 100 : 0} className="h-1 flex-1 rounded-none" aria-label={text.progress(session.index, total)} />
          <span className="w-12 text-right text-[14px] font-medium text-muted-foreground tabular-nums">{text.progress(Math.min(session.index, total), total)}</span>
        </div>

        {current ? (
          <article className={cn(card, "mt-6 p-5 sm:p-8")} aria-live="polite">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className={cn("text-[14px] font-semibold", kindTone[current.kind])}>{text.kinds[current.kind]}</span>
              {current.level && <LevelMeter level={current.level} label={text.levels[current.level]} />}
            </div>
            <h2 className="mt-3 text-xl leading-8 font-bold text-balance text-foreground sm:text-2xl sm:leading-9">{current.title}</h2>
            <p className="mt-1 text-[15px] text-muted-foreground">{deck.postTitles[current.slug]}</p>

            {session.isRevealed ? (
              <>
                <div className="mt-6 border-t border-border pt-5">
                  <AnswerBody html={answer} loadingLabel={text.loadingAnswer} emptyLabel={text.noAnswer} />
                  <a href={postHref(locale, current)} className="mt-4 inline-flex h-9 items-center gap-1 text-[14px] font-medium text-primary underline-offset-4 hover:underline">
                    {text.readInPost}
                    <ArrowRight className="size-3.5" />
                  </a>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button variant="outline" size="lg" className="h-12 text-[16px] font-semibold" onClick={() => grade(false)}>
                    <RotateCcw className="size-4" />
                    {text.forgot}
                    <Kbd>1</Kbd>
                  </Button>
                  <Button size="lg" className="h-12 text-[16px] font-semibold" onClick={() => grade(true)}>
                    <Check className="size-4" />
                    {text.gotIt}
                    <Kbd inverted>2</Kbd>
                  </Button>
                </div>
              </>
            ) : (
              <Button size="lg" className="mt-8 h-12 w-full text-base font-semibold" onClick={reveal} autoFocus>
                {text.reveal}
                <Kbd inverted>Space</Kbd>
              </Button>
            )}
          </article>
        ) : (
          <Finished
            locale={locale}
            text={text}
            session={session}
            onRetry={() => setSession({ queue: session.missed, index: 0, missed: [], known: 0, isPractice: true, isRevealed: false })}
            onRestart={onRestart}
            onExit={onExit}
          />
        )}
      </div>
    </div>
  );
}

function Kbd({ children, inverted }: { children: string; inverted?: boolean }) {
  return <kbd className={cn("ml-1 hidden px-1.5 py-0.5 font-sans text-[11px] font-medium sm:inline", inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted text-muted-foreground")}>{children}</kbd>;
}

function Finished({ locale, text, session, onRetry, onRestart, onExit }: { locale: Locale; text: ReviewStrings; session: Session; onRetry: () => void; onRestart: () => void; onExit: () => void }) {
  const store = useProgress();
  const total = session.queue.length;
  const days = streak(store);
  return (
    <section className={cn(card, "mt-6 p-6 sm:p-8")} aria-labelledby="finished-title">
      <h2 id="finished-title" className="text-[26px] font-bold tracking-[-0.02em] text-foreground">
        {text.finished}
      </h2>
      <p className="mt-3 text-[40px] leading-[48px] font-bold text-primary tabular-nums">{text.score(session.known, total)}</p>
      <p className="mt-3 text-base text-muted-foreground">{session.isPractice ? text.practiceDone : text.finishedBody(total)}</p>
      {days > 0 && <p className="mt-2 text-sm font-medium text-foreground">{text.streak(days)}</p>}
      {session.missed.length > 0 && (
        <div className="mt-6 border-t border-border pt-5">
          <h3 className="text-sm font-semibold text-foreground">{text.missedTitle}</h3>
          <ul className="mt-2 space-y-1.5 text-sm">
            {session.missed.map((item) => (
              <li key={item.id}>
                <a href={postHref(locale, item)} className="text-primary hover:underline">
                  {item.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        {session.missed.length > 0 && (
          <Button size="lg" className="h-11 font-semibold" onClick={onRetry} autoFocus>
            <RotateCcw className="size-4" />
            {text.retry(session.missed.length)}
          </Button>
        )}
        <Button size="lg" variant={session.missed.length ? "outline" : "default"} className="h-11 font-semibold" onClick={onRestart} autoFocus={!session.missed.length}>
          <Layers className="size-4" />
          {text.again}
        </Button>
        <Button size="lg" variant="ghost" className="h-11" onClick={onExit}>
          {text.back}
        </Button>
      </div>
    </section>
  );
}
