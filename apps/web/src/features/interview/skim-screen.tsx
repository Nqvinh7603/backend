"use client";

import { BookOpen, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { SaveButton } from "@/features/me/save-button";
import { useHydrated } from "@/features/progress/use-progress";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ProtectedAnswer } from "@/features/pro/protected-answer";
import type { Locale } from "@/lib/i18n";
import { FilterSelect, isTypingTarget, useAnswer, usePrefetchAnswer } from "./card-parts";
import { matchesArea, type QuestionCard, type QuestionLevel } from "./deck";
import { LearnButton } from "./learn-button";
import { carryIndex, oldPracticeKey, practiceCards, practiceKey, type PracticeArea } from "./practice-deck";
import { interviewStrings } from "./strings";

// Lướt nhanh (01/12/2026, chủ dự án: "lướt qua hết các câu hỏi cho dễ hiểu"): mỗi màn một câu với thẻ chốt hiện sẵn
// (Trả lời ngắn: một câu, một hình, 3 ý phải nói), không lật, không chấm. ← → / vuốt / nút để đi; Lưu để xem lại sau,
// "Đánh dấu đã học" đưa câu vào lịch Ôn lại; link sang trang câu để đọc giải thích sâu.
// Chưa có Pro: chỉ câu free (câu pro cần đáp án Pro, mỗi câu tính vào hạn mức ngày). Vị trí đang lướt nhớ theo bộ lọc
// trong localStorage (tiện ích của từng máy, hỏng thì bắt đầu lại từ câu đầu).
type Filters = { level: "all" | QuestionLevel; area: string };
const STORAGE_KEY = "skim-position";

function readPosition(key: string) {
  try {
    const value = Number(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}")[key]);
    return Number.isInteger(value) && value >= 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function writePosition(key: string, index: number) {
  try {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...all, [key]: index }));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ mất vị trí khi tải lại trang.
  }
}

export function SkimScreen({ locale, questions, topics }: { locale: Locale; questions: QuestionCard[]; topics: PracticeArea[] }) {
  const text = interviewStrings(locale);
  const t = text.skim;
  const { user } = useCurrentUser();
  const canReadPro = isProUser(user);
  const [filters, setFilters] = useState<Filters>({ level: "all", area: "all" });
  const filterKey = practiceKey(filters.area, filters.level);
  const inFilter = useMemo(() => practiceCards(questions, topics, filters.area, filters.level), [questions, filters, topics]);
  // Câu chỉ có ở Pro Max: chỉ lướt khi đọc được câu Max (Max, quản trị, người mua Pro trước 22/12/2026 đang có Pro); với Pro thường thì bỏ khỏi bộ thẻ.
  const canReadMax = Boolean(user && (user.bypass || user.max || user.maxQuestions));
  const canOpen = useCallback((item: QuestionCard) => item.access === "free" || (canReadPro && (!item.max || canReadMax)), [canReadPro, canReadMax]);
  const deck = useMemo(() => inFilter.filter(canOpen), [inFilter, canOpen]);
  const hiddenPro = canReadPro ? 0 : inFilter.length - deck.length;
  const [position, setPosition] = useState<{ key: string; index: number } | null>(null);
  // Vị trí đã lướt của bộ lọc này: chỉ đọc sau khi hydrate, để HTML server và trình duyệt khớp nhau.
  const isHydrated = useHydrated();
  const stored = useMemo(() => {
    if (!isHydrated) return 0;
    const old = readPosition(oldPracticeKey(filters.area, filters.level)) ?? 0;
    const oldDeck = () => questions.filter((item) => canOpen(item) && (filters.level === "all" || item.level === filters.level) && matchesArea(topics, filters.area, item.topic));
    return readPosition(filterKey) ?? (old > 0 ? carryIndex(oldDeck(), deck, old) : 0);
  }, [isHydrated, filterKey, filters, questions, topics, canOpen, deck]);
  const saved = position?.key === filterKey ? position.index : stored;
  const index = Math.min(saved, deck.length);
  const card = deck[index];
  const isDone = deck.length > 0 && index >= deck.length;
  const answer = useAnswer(locale, card, canReadPro);
  usePrefetchAnswer(locale, deck[index + 1]);
  const topRef = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(next, deck.length));
      setPosition({ key: filterKey, index: clamped });
      writePosition(filterKey, clamped);
      const top = topRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0) topRef.current?.scrollIntoView({ block: "start" });
    },
    [deck.length, filterKey],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingTarget(event.target)) return;
      if (event.key === "ArrowRight") go(index + 1);
      else if (event.key === "ArrowLeft") go(index - 1);
      else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, index]);

  // Vuốt ngang trên điện thoại: quãng ngang ≥ 60px và lớn hơn quãng dọc (không bắt nhầm khi cuộn).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: React.TouchEvent) => {
    const point = event.touches[0];
    touch.current = { x: point.clientX, y: point.clientY };
  };
  const onTouchEnd = (event: React.TouchEvent) => {
    const start = touch.current;
    touch.current = null;
    if (!start || (event.target instanceof Element && event.target.closest(".diagram, pre, table"))) return;
    const point = event.changedTouches[0];
    const dx = point.clientX - start.x;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(point.clientY - start.y) * 1.5) go(index + (dx < 0 ? 1 : -1));
  };

  const short = answer && typeof answer === "object" ? answer.short : "";
  const body =
    answer === undefined ? (
      <p className="text-ui text-muted-foreground">{t.loading}</p>
    ) : answer === "limit" ? (
      <p className="text-ui text-muted-foreground">{t.limit}</p>
    ) : !short ? (
      <p className="text-ui text-muted-foreground">{t.empty}</p>
    ) : (
      <div className="prose answer-short answer-prose max-w-none" dangerouslySetInnerHTML={{ __html: short }} />
    );

  return (
    <div ref={topRef} className="mt-8 min-h-[calc(100dvh-14rem)] scroll-mt-24">
      <div className="flex flex-col gap-3 sm:flex-row">
        <FilterSelect label={text.area} value={filters.area} options={[{ value: "all", label: text.allAreas }, ...topics.map((topic) => ({ value: topic.id, label: topic.label, isExtended: topic.extended }))]} onChange={(area) => setFilters({ ...filters, area })} className="sm:w-64" />
        <FilterSelect label={text.level} value={filters.level} options={(["all", "junior", "mid", "senior"] as const).map((value) => ({ value, label: text.levels[value] }))} onChange={(level) => setFilters({ ...filters, level: level as Filters["level"] })} className="sm:w-40" />
      </div>
      {hiddenPro > 0 && <p className="mt-3 text-meta text-muted-foreground">{t.proOnly(hiddenPro)}</p>}

      {deck.length === 0 ? (
        <p className="mt-8 text-ui text-muted-foreground">{t.nothing}</p>
      ) : (
        <>
          <div className="mt-6 flex items-center gap-4">
            <span className="shrink-0 text-ui font-semibold tabular-nums text-foreground">{t.counter(Math.min(index + 1, deck.length), deck.length)}</span>
            <Progress value={(Math.min(index + 1, deck.length) / deck.length) * 100} aria-label={t.counter(Math.min(index + 1, deck.length), deck.length)} className="h-1.5" />
            {/* Từ lg: nút đi ở hàng đếm, luôn thấy mà không phải cuộn qua sơ đồ. Dưới lg: thanh dính đáy (bên dưới). */}
            <div className="hidden shrink-0 items-center gap-2 lg:flex">
              <span className="mr-2 text-meta text-muted-foreground">← →</span>
              <Button variant="outline" size="sm" onClick={() => go(index - 1)} disabled={index === 0}>
                {t.prev}
              </Button>
              <Button size="sm" onClick={() => go(index + 1)} disabled={isDone}>
                {t.next}
              </Button>
            </div>
          </div>

          {isDone ? (
            <section className="mt-6 border border-border bg-card p-6">
              <h2 className="text-subhead text-foreground">{t.done}</h2>
              <Button className="mt-4" onClick={() => go(0)}>
                <RotateCcw />
                {t.restart}
              </Button>
            </section>
          ) : (
            card && (
              <article key={card.id} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} className="skim-card mt-6 border border-border bg-card p-5 sm:p-7">
                <LevelMeter level={card.level} label={text.levels[card.level]} className="text-meta" />
                <h2 className="mt-2 text-subhead text-balance text-foreground sm:text-heading">
                  <Link href={card.href} prefetch={false} className="hover:text-primary">
                    {card.title}
                  </Link>
                </h2>
                <div className="mt-5">{card.access === "pro" && short ? <ProtectedAnswer locale={locale}>{body}</ProtectedAnswer> : body}</div>
                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <LearnButton id={card.id} labels={{ markLearned: text.reader.markLearned, learned: text.reader.learned }} />
                  <SaveButton locale={locale} kind="question" id={card.id} />
                  <Button asChild variant="ghost" className="text-muted-foreground">
                    <Link href={card.href} prefetch={false}>
                      <BookOpen />
                      {t.readMore}
                    </Link>
                  </Button>
                </div>
              </article>
            )
          )}

          {/* Dưới lg: dính ngay trên thanh menu đáy của khung app (h-16 + vùng an toàn). */}
          <nav aria-label={text.reader.pager} className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 mt-4 flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 sm:-mx-8 sm:px-8 lg:hidden">
            <Button variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
              {t.prev}
            </Button>
            <Button onClick={() => go(index + 1)} disabled={isDone}>
              {t.next}
            </Button>
          </nav>
        </>
      )}
    </div>
  );
}
