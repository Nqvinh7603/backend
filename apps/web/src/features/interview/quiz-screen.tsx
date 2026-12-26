"use client";

import { BookOpen, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckDraw } from "@/components/ui/check-draw";
import { Progress } from "@/components/ui/progress";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { gradeCard } from "@/features/progress/store";
import { useHydrated } from "@/features/progress/use-progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { formatQuizResult } from "@/features/share/quiz-result";
import { ShareButton } from "@/features/share/share-button";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { FilterSelect, isTypingTarget, useAnswer } from "./card-parts";
import { loadQuizzes, optionOrder, sameIdeaCard, type QuestionCard, type QuestionLevel, type Quiz } from "./deck";
import { groupOfTopic } from "./groups";
import { LockedFilter } from "./locked-filter";
import { practiceCards, practiceKey, type PracticeArea } from "./practice-deck";
import { previewQuiz, QUIZ_STORE, readEntries, restoreQuiz, settleQuiz, writeEntry, type QuizPick, type QuizSaved } from "./practice-store";
import { QuizText, WrongReason } from "./quiz-text";
import { interviewStrings } from "./strings";
import "./answer.css";

// Trắc nghiệm (01/12/2026, chủ dự án: "làm mới nhớ, đỡ chán hơn là đọc"): mỗi câu phỏng vấn một câu hỏi 4 lựa chọn
// (frontmatter `quiz:`, đi cùng JSON đáp án nên câu pro vẫn sau cổng Pro). Chọn là khoá, tô đúng / sai, hiện lời giải thích.
// Kết quả chấm vào lịch Ôn lại (gradeCard): sai thì câu quay lại ngày mai, đúng thì lên hộp. Đi lần lượt hết câu của
// bộ lọc; vị trí và kết quả nhớ theo bộ lọc trong localStorage (tiện ích của từng máy). Hết lượt thì làm lại câu sai.
type Filters = { level: "all" | QuestionLevel; area: string };
const LETTERS = ["A", "B", "C", "D"];

export function QuizScreen({ locale, questions, topics }: { locale: Locale; questions: QuestionCard[]; topics: PracticeArea[] }) {
  const text = interviewStrings(locale);
  const t = text.quiz;
  const { user, isLoading: isUserLoading } = useCurrentUser();
  const canReadPro = isProUser(user);
  const [filters, setFilters] = useState<Filters>({ level: "all", area: "all" });
  const filterKey = practiceKey(filters.area, filters.level);
  const inFilter = useMemo(() => practiceCards(questions, topics, filters.area, filters.level), [questions, filters, topics]);
  const canOpen = useCallback((item: QuestionCard) => canReadPro || item.access === "free", [canReadPro]);
  const all = useMemo(() => inFilter.filter(canOpen), [inFilter, canOpen]);
  const hiddenPro = inFilter.length - all.length;

  // Tiến độ của bộ lọc này: chỉ đọc localStorage sau khi hydrate, để HTML server và trình duyệt khớp nhau.
  const isHydrated = useHydrated();
  // isEarly: bấm lúc /api/me chưa về, vị trí đếm trên bộ câu miễn phí.
  const [state, setState] = useState<{ key: string; saved: QuizSaved; isEarly: boolean } | null>(null);
  const restored = useMemo(() => {
    if (!isHydrated) return undefined;
    const entries = readEntries(QUIZ_STORE);
    const scope = { questions, areas: topics, ...filters, canOpen };
    return isUserLoading ? previewQuiz(entries, scope, all) : restoreQuiz(entries, scope, all);
  }, [isHydrated, isUserLoading, questions, topics, filters, canOpen, all]);
  const saved = useMemo<QuizSaved>(() => {
    const moved = state?.key === filterKey ? state : null;
    if (!moved) return restored ?? { index: 0, results: {} };
    return moved.isEarly && !isUserLoading ? settleQuiz(restored, moved.saved) : moved.saved;
  }, [state, filterKey, restored, isUserLoading]);
  // Câu trả lời lúc /api/me chưa về: lưu khi đã biết quyền, cùng vị trí đúng của tài khoản.
  const hasEarly = Boolean(state?.isEarly && state.key === filterKey && !isUserLoading);
  useEffect(() => {
    if (hasEarly) writeEntry(QUIZ_STORE, filterKey, saved);
  }, [hasEarly, filterKey, saved]);
  // Làm lại câu sai: danh sách id cố định lúc bấm, không lưu (tải lại trang thì về lượt chính).
  const [retry, setRetry] = useState<{ key: string; ids: string[]; index: number; isSameIdea?: boolean } | null>(null);
  const isRetrying = retry?.key === filterKey;
  const deck = useMemo(() => (isRetrying ? all.filter((item) => retry.ids.includes(item.id)) : all), [all, isRetrying, retry]);
  const index = Math.min(isRetrying ? retry.index : saved.index, deck.length);
  const card = deck[index];
  const isDone = deck.length > 0 && index >= deck.length;
  // Câu free: JSON trắc nghiệm công khai theo chủ đề (khách dùng được). Câu pro: lấy quiz trong đáp án Pro (cổng Pro + hạn mức).
  const freeQuizzes = useFreeQuizzes(locale, card?.access === "free" ? card.topic : undefined);
  usePrefetchQuizzes(locale, deck[index + 1]);
  const proAnswer = useAnswer(locale, card?.access === "pro" ? card : undefined, canReadPro);
  const loaded: Quiz | null | undefined | "limit" = !card
    ? null
    : card.access === "pro"
      ? proAnswer === undefined || proAnswer === "limit"
        ? proAnswer
        : proAnswer === "locked" || proAnswer === "max" || !proAnswer
          ? null
          : (proAnswer.quiz ?? null)
      : freeQuizzes?.topic === card.topic
        ? (freeQuizzes.map[card.id] ?? null)
        : undefined;
  const quiz: Quiz | undefined = loaded && loaded !== "limit" ? loaded : undefined;

  // Câu đang hiện đã chọn chưa: trong lượt làm lại thì chỉ tính lựa chọn của lượt này.
  const [retryPicks, setRetryPicks] = useState<Record<string, QuizPick>>({});
  const picked = card ? (isRetrying ? retryPicks[card.id] : saved.results[card.id]) : undefined;
  const results = Object.entries(saved.results).filter(([id]) => all.some((item) => item.id === id));
  const right = results.filter(([, result]) => result.ok).length;
  const missed = results.filter(([, result]) => !result.ok).map(([id]) => id);
  // Khoe điểm (từ 5 câu đã làm): link /share/quiz/<đúng>-<tổng>-<nhóm>/ có ảnh điểm khi dán lên mạng xã hội.
  // Link chỉ nhận id nhóm (quiz-result.ts), nên chủ đề mở rộng ghi tên nhóm chứa nó.
  const area = topics.find((topic) => topic.id === filters.area);
  const shareArea = (area?.extended ? groupOfTopic(area.topics[0])?.id : area?.id) ?? "all";
  const areaLabel = topics.find((topic) => topic.id === shareArea)?.label ?? text.share.allAreas;
  const shareUrl = absoluteUrl(localePath(locale, `/share/quiz/${formatQuizResult({ right, total: results.length, area: shareArea })}/`));
  const canShare = results.length >= 5;
  const topRef = useRef<HTMLDivElement>(null);
  // Sau khi chọn: kéo lời giải thích và nút Câu tiếp vào màn hình (trên điện thoại chúng nằm dưới 4 lựa chọn).
  const feedbackRef = useRef<HTMLDivElement>(null);
  const justPicked = useRef(false);
  // Câu vừa chọn ở lần mở này: chỉ nó có chuyển động, câu đã chọn từ trước (tải lại trang) thì đứng yên.
  const [freshId, setFreshId] = useState<string | null>(null);
  useEffect(() => {
    if (!picked || !justPicked.current) return;
    justPicked.current = false;
    feedbackRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [picked]);

  const store = useCallback(
    (next: QuizSaved) => {
      setState({ key: filterKey, saved: next, isEarly: isUserLoading });
      if (!isUserLoading) writeEntry(QUIZ_STORE, filterKey, next);
    },
    [filterKey, isUserLoading],
  );

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(next, deck.length));
      if (isRetrying && retry.isSameIdea) {
        // Xong câu cùng ý: về lượt chính, sang câu sau câu vừa sai.
        setRetry(null);
        store({ ...saved, index: Math.min(saved.index + 1, all.length) });
      } else if (isRetrying) setRetry({ ...retry, index: clamped });
      else store({ ...saved, index: clamped });
      const top = topRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) topRef.current?.scrollIntoView({ block: "start" });
    },
    [all.length, deck.length, isRetrying, retry, saved, store],
  );

  const choose = useCallback(
    (pick: number) => {
      if (!card || !quiz || picked) return;
      const result = { ok: pick === quiz.answer, pick };
      if (isRetrying) setRetryPicks((current) => ({ ...current, [card.id]: result }));
      // Lượt làm lại ghi đè kết quả cũ: làm đúng thì câu ra khỏi danh sách câu sai.
      store({ ...saved, results: { ...saved.results, [card.id]: result } });
      gradeCard(card.id, result.ok);
      justPicked.current = true;
      setFreshId(card.id);
    },
    [card, quiz, picked, isRetrying, saved, store],
  );

  const order = useMemo(() => (card ? optionOrder(card.id) : [0, 1, 2, 3]), [card]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      const slot = ["1", "2", "3", "4"].indexOf(event.key);
      if (slot !== -1 && quiz && !picked) choose(order[slot]);
      else if ((event.key === "Enter" || event.key === "ArrowRight") && (picked || (loaded !== undefined && !quiz))) go(index + 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, go, index, order, picked, quiz, loaded]);

  const startRetry = () => {
    setRetryPicks({});
    setRetry({ key: filterKey, ids: missed, index: 0 });
  };
  // Vừa sai ở lượt chính: mời một câu khác cùng bộ, chỉ trong các câu người này mở được.
  const sameIdea = card && picked && !picked.ok && !isRetrying ? sameIdeaCard(all, card, saved.results) : undefined;
  const startSameIdea = (id: string) => {
    setRetryPicks({});
    setRetry({ key: filterKey, ids: [id], index: 0, isSameIdea: true });
  };
  const restart = () => {
    setRetry(null);
    store({ index: 0, results: {} });
  };

  return (
    <div ref={topRef} className="mt-8 min-h-[calc(100dvh-14rem)] scroll-mt-24">
      <div className="flex flex-col gap-3 sm:flex-row">
        <FilterSelect label={text.area} value={filters.area} options={[{ value: "all", label: text.allAreas }, ...topics.map((topic) => ({ value: topic.id, label: topic.label, isExtended: topic.extended }))]} onChange={(area) => setFilters({ ...filters, area })} className="sm:w-64" />
        <FilterSelect label={text.level} value={filters.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setFilters({ ...filters, level: level as Filters["level"] })} className="sm:w-40" />
      </div>
      {hiddenPro > 0 && all.length > 0 && <p className="mt-3 text-meta text-muted-foreground">{t.proOnly(hiddenPro)}</p>}

      {all.length === 0 ? (
        inFilter.length === 0 ? (
          <p className="mt-8 text-ui text-muted-foreground">{t.nothing}</p>
        ) : isUserLoading ? (
          <p className="mt-8 text-ui text-muted-foreground">{t.loading}</p>
        ) : (
          <LockedFilter locale={locale} locked={inFilter} />
        )
      ) : (
        <>
          <div className="mt-6 flex items-center gap-4">
            <span className="shrink-0 text-ui font-semibold tabular-nums text-foreground">{t.counter(Math.min(index + 1, deck.length), deck.length)}</span>
            <Progress value={(Math.min(index, deck.length) / Math.max(deck.length, 1)) * 100} aria-label={t.counter(Math.min(index + 1, deck.length), deck.length)} className="h-1.5" />
            <span className="shrink-0 text-ui tabular-nums text-muted-foreground">
              {/* Đúng thêm một câu thì điểm nảy một nhịp. */}
              <span key={right} className={picked?.ok && freshId === card?.id ? "answer-score" : undefined}>
                {t.score(right, results.length)}
              </span>
            </span>
            {canShare && <ShareButton locale={locale} url={shareUrl} title={text.share.shareTitle(right, results.length, areaLabel)} compact className="shrink-0" />}
          </div>
          {!isUserLoading && !user && results.length >= 5 && (
            <section className="mt-5 flex flex-col gap-3 border border-primary/30 bg-primary-light px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-ui font-semibold text-foreground">{t.guestTitle}</p>
                <p className="mt-0.5 text-meta text-muted-foreground">{t.guestBody}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button asChild size="sm">
                  <Link href={`${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/quiz/"))}`} prefetch={false}>
                    {t.guestSignup}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href={`${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/interview/quiz/"))}`} prefetch={false}>
                    {t.guestLogin}
                  </Link>
                </Button>
              </div>
            </section>
          )}
          {isRetrying && (
            <p className="mt-3 flex flex-wrap items-center gap-x-3 text-meta text-muted-foreground">
              {retry.isSameIdea ? t.sameIdeaNow : t.retrying(retry.ids.length)}
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => setRetry(null)}>
                {t.backToAll}
              </button>
            </p>
          )}

          {isDone ? (
            <section className="mt-6 border border-border bg-card p-6">
              <h2 className="text-subhead text-foreground">{t.done}</h2>
              <p className="mt-2 text-body text-muted-foreground">{t.result(right, all.length)}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {missed.length > 0 && (
                  <Button onClick={startRetry}>
                    <RotateCcw />
                    {t.retryWrong(missed.length)}
                  </Button>
                )}
                <Button variant={missed.length > 0 ? "outline" : "default"} onClick={restart}>
                  <RotateCcw />
                  {t.restart}
                </Button>
                {canShare && <ShareButton locale={locale} url={shareUrl} title={text.share.shareTitle(right, results.length, areaLabel)} />}
              </div>
            </section>
          ) : (
            card && (
              <article key={card.id} className="mt-6 border border-border bg-card p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <LevelMeter level={card.level} label={text.levels[card.level]} className="text-meta" />
                  <Link href={card.href} prefetch={false} className="min-w-0 truncate text-meta text-muted-foreground hover:text-primary">
                    {card.title}
                  </Link>
                </div>
                {loaded === undefined ? (
                  <p className="mt-5 text-ui text-muted-foreground">{t.loading}</p>
                ) : loaded === "limit" ? (
                  <p className="mt-5 text-ui text-muted-foreground">{t.limit}</p>
                ) : !quiz ? (
                  <div className="mt-5">
                    <p className="text-ui text-muted-foreground">{t.missing}</p>
                    <Button className="mt-4" variant="outline" onClick={() => go(index + 1)}>
                      {t.skip}
                    </Button>
                  </div>
                ) : (
                  <>
                    <h2 className="mt-4 text-subhead text-pretty text-foreground">
                      <QuizText text={quiz.question} />
                    </h2>
                    <div role="group" aria-label={t.options} className="mt-5 grid gap-2">
                      {order.map((option, slot) => {
                        const isAnswer = option === quiz.answer;
                        const isPick = picked?.pick === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            disabled={Boolean(picked)}
                            aria-pressed={isPick}
                            onClick={() => choose(option)}
                            data-fresh={freshId === card.id || undefined}
                            data-result={picked ? (isAnswer ? "right" : isPick ? "wrong" : undefined) : undefined}
                            className={cn(
                              "answer flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-body transition-colors",
                              !picked && "border-border-strong bg-card hover:border-primary hover:bg-primary/5",
                              picked && isAnswer && "border-success text-foreground",
                              picked && isPick && !isAnswer && "border-destructive bg-destructive/10 text-foreground",
                              picked && !isAnswer && !isPick && "border-border text-muted-foreground",
                            )}
                          >
                            <span
                              className={cn(
                                "answer-key flex size-6 shrink-0 items-center justify-center rounded-md border text-meta font-semibold",
                                picked && isAnswer ? "border-success bg-success text-white" : picked && isPick ? "border-destructive bg-destructive text-white" : "border-border-strong text-muted-foreground",
                              )}
                              aria-hidden
                            >
                              {picked && isAnswer ? <CheckDraw className="size-3.5" /> : picked && isPick ? <X className="size-3.5" /> : LETTERS[slot]}
                            </span>
                            <span className="min-w-0 pt-0.5 wrap-anywhere">
                              <QuizText text={quiz.options[option]} />
                              {picked && <WrongReason quiz={quiz} option={option} />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    {picked ? (
                      <div ref={feedbackRef} aria-live="polite" className="mt-5 scroll-mb-24 border-t border-border pt-5">
                        <p className={cn("text-ui font-semibold", picked.ok ? "text-success" : "text-destructive")}>{picked.ok ? t.correct : t.wrong}</p>
                        <p className="mt-1.5 text-body text-foreground">
                          <QuizText text={quiz.why} />
                        </p>
                        <div className="mt-5 flex flex-wrap items-center gap-2">
                          <Button onClick={() => go(index + 1)}>
                            {t.next}
                          </Button>
                          {sameIdea && (
                            <Button variant="outline" onClick={() => startSameIdea(sameIdea.id)}>
                              {t.sameIdea}
                            </Button>
                          )}
                          <Button asChild variant="ghost" className="text-muted-foreground">
                            <Link href={card.href} prefetch={false}>
                              <BookOpen />
                              {t.readCard}
                            </Link>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-4 hidden text-meta text-muted-foreground lg:block">{t.keys}</p>
                    )}
                  </>
                )}
              </article>
            )
          )}
        </>
      )}
    </div>
  );
}

function useFreeQuizzes(locale: Locale, topic: string | undefined) {
  const [state, setState] = useState<{ topic: string; map: Record<string, Quiz> } | null>(null);
  useEffect(() => {
    if (!topic) return;
    let isCancelled = false;
    loadQuizzes(locale, topic).then((map) => {
      if (!isCancelled) setState({ topic, map });
    });
    return () => {
      isCancelled = true;
    };
  }, [locale, topic]);
  return state;
}

function usePrefetchQuizzes(locale: Locale, card: QuestionCard | undefined) {
  const topic = card?.access === "free" ? card.topic : undefined;
  useEffect(() => {
    if (topic) void loadQuizzes(locale, topic);
  }, [locale, topic]);
}
