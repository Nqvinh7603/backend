"use client";

import { ArrowRight, Check, CloudCheck, CloudOff, HardDrive, Layers, LoaderCircle, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { buildQueue } from "@/features/progress/leitner";
import { dayLog, gradeCard, logActivity, streak } from "@/features/progress/store";
import { refreshNow, useHydrated, useNow, useProgress, useSyncStatus } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { AnswerBody, FilterSelect, isTypingTarget, kindTone, Segmented, useAnswer, usePrefetchAnswer } from "./card-parts";
import { CARD_KINDS, postHref, type AreaOption, type CardKind, type CardLevel, type DeckCard, type ReviewDeck } from "./deck";
import { reviewStrings, type ReviewStrings } from "./strings";

const SESSION_SIZE = 20;
const card = "rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10";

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
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1100px]">
        <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{text.title}</h1>
        <p className="mt-2 max-w-2xl text-base leading-[26px] text-muted-foreground">{text.body}</p>

        <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className={cn(card, "p-5 sm:p-6")} aria-labelledby="session-title">
            <h2 id="session-title" className="text-lg font-bold text-foreground">
              {text.session}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{text.sessionBody(SESSION_SIZE)}</p>

            <div className="mt-5 space-y-3">
              <Segmented label={text.kind} value={filters.kind} options={(["all", ...CARD_KINDS] as const).map((value) => ({ value, label: text.kinds[value] }))} onChange={(kind) => setFilters({ ...filters, kind })} />
              <div className="flex flex-col gap-3 sm:flex-row">
                <FilterSelect label={text.level} value={filters.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setFilters({ ...filters, level: level as Filters["level"] })} />
                <FilterSelect label={text.area} value={filters.area} options={[{ value: "all", label: text.allAreas }, ...areas.map((area) => ({ value: area.id, label: area.label }))]} onChange={(area) => setFilters({ ...filters, area })} />
              </div>
              {filters.post && (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-foreground">
                  <span className="text-muted-foreground">{text.fromPost}</span>
                  <span className="font-medium">{deck.postTitles[filters.post]}</span>
                  <button type="button" className="inline-flex items-center gap-1 text-primary hover:underline" onClick={() => setFilters({ ...filters, post: "" })}>
                    <X className="size-3.5" />
                    {text.clearPost}
                  </button>
                </p>
              )}
            </div>

            <dl className="mt-6 grid grid-cols-3 divide-x divide-border rounded-xl bg-muted/60 py-3 text-center">
              <Stat label={text.due} value={isHydrated ? stats.due : undefined} className="text-primary" />
              <Stat label={text.unseen} value={isHydrated ? stats.unseen : undefined} />
              <Stat label={text.learning} value={isHydrated ? stats.learning : undefined} className="text-success" />
            </dl>

            <Button size="lg" className="mt-5 h-12 w-full rounded-xl text-base font-semibold" disabled={!isHydrated || startCount === 0} onClick={start}>
              <Layers className="size-5" />
              {text.start(startCount)}
            </Button>
            {isHydrated && startCount === 0 && <p className="mt-3 text-sm text-muted-foreground">{text.nothing}</p>}
          </section>

          <aside className={cn(card, "h-fit p-5")}>
            <h2 className="text-base font-bold text-foreground">{text.today}</h2>
            <p className="mt-3 text-3xl font-extrabold text-foreground tabular-nums">{isHydrated ? today.cards : "–"}</p>
            <p className="text-sm text-muted-foreground">{text.answeredToday}</p>
            <p className="mt-4 text-sm font-medium text-foreground">{text.streak(isHydrated ? days : 0)}</p>
            <SyncLine text={text} className="mt-4 border-t border-border pt-4" />
          </aside>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, className }: { label: string; value: number | undefined; className?: string }) {
  return (
    <div className="px-2">
      <dd className={cn("text-2xl font-extrabold text-foreground tabular-nums", className)}>{value ?? "–"}</dd>
      <dt className="mt-0.5 text-xs text-muted-foreground">{label}</dt>
    </div>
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
    <div className="px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="sm" className="-ml-2 h-9 rounded-xl px-2.5" onClick={onExit}>
            <X className="size-4" />
            {text.exit}
          </Button>
          <Progress value={total ? (Math.min(session.index, total) / total) * 100 : 0} className="h-1.5 flex-1" aria-label={text.progress(session.index, total)} />
          <span className="w-12 text-right text-sm font-medium text-muted-foreground tabular-nums">{text.progress(Math.min(session.index, total), total)}</span>
        </div>

        {current ? (
          <article className={cn(card, "mt-6 p-5 sm:p-8")} aria-live="polite">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className={cn("text-sm font-semibold", kindTone[current.kind])}>{text.kinds[current.kind]}</span>
              {current.level && <LevelMeter level={current.level} label={text.levels[current.level]} />}
            </div>
            <h2 className="mt-3 text-xl leading-8 font-bold text-balance text-foreground sm:text-2xl sm:leading-9">{current.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{deck.postTitles[current.slug]}</p>

            {session.isRevealed ? (
              <>
                <div className="mt-6 border-t border-border pt-5">
                  <AnswerBody html={answer} loadingLabel={text.loadingAnswer} emptyLabel={text.noAnswer} />
                  <a href={postHref(locale, current)} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    {text.readInPost}
                    <ArrowRight className="size-3.5" />
                  </a>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  <Button variant="outline" size="lg" className="h-12 rounded-xl text-base font-semibold" onClick={() => grade(false)}>
                    <RotateCcw className="size-4" />
                    {text.forgot}
                    <Kbd>1</Kbd>
                  </Button>
                  <Button size="lg" className="h-12 rounded-xl text-base font-semibold" onClick={() => grade(true)}>
                    <Check className="size-4" />
                    {text.gotIt}
                    <Kbd inverted>2</Kbd>
                  </Button>
                </div>
              </>
            ) : (
              <Button size="lg" className="mt-8 h-12 w-full rounded-xl text-base font-semibold" onClick={reveal} autoFocus>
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
  return <kbd className={cn("ml-1 hidden rounded-md px-1.5 py-0.5 font-sans text-[11px] font-medium sm:inline", inverted ? "bg-primary-foreground/15 text-primary-foreground" : "bg-muted text-muted-foreground")}>{children}</kbd>;
}

function Finished({ locale, text, session, onRetry, onRestart, onExit }: { locale: Locale; text: ReviewStrings; session: Session; onRetry: () => void; onRestart: () => void; onExit: () => void }) {
  const store = useProgress();
  const total = session.queue.length;
  const days = streak(store);
  return (
    <section className={cn(card, "mt-6 p-6 sm:p-8")} aria-labelledby="finished-title">
      <h2 id="finished-title" className="text-2xl font-extrabold text-foreground">
        {text.finished}
      </h2>
      <p className="mt-3 text-4xl font-extrabold text-primary tabular-nums">{text.score(session.known, total)}</p>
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
          <Button size="lg" className="h-11 rounded-xl font-semibold" onClick={onRetry} autoFocus>
            <RotateCcw className="size-4" />
            {text.retry(session.missed.length)}
          </Button>
        )}
        <Button size="lg" variant={session.missed.length ? "outline" : "default"} className="h-11 rounded-xl font-semibold" onClick={onRestart} autoFocus={!session.missed.length}>
          <Layers className="size-4" />
          {text.again}
        </Button>
        <Button size="lg" variant="ghost" className="h-11 rounded-xl" onClick={onExit}>
          {text.back}
        </Button>
      </div>
    </section>
  );
}
