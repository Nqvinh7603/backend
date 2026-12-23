"use client";

import { ArrowRight, Check, Download, GitMerge, Moon, OctagonX, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { TweenNumber } from "@/components/ui/tween-number";
import { useCurrentUser } from "@/features/auth/current-user";
import { SHARE_REF } from "@/features/share/result-card";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import type { NightPr } from "./bank";
import { drawRound, formatLoss, formatShift, isRight, lossOf, rightAnswers, ROUND_TOTAL, scoreShift, shiftClock, shiftImagePath, shiftResultPath, type Choice, type ShiftResult } from "./game";
import { reportNight } from "./night-events";
import { PrDiff } from "./pr-diff";
import { ShiftSummary } from "./shift-summary";
import { nightStrings } from "./strings";
import { useSwipe } from "./use-swipe";

// Chạm đúp vào Merge không được rơi luôn vào "PR tiếp theo" (hai nút nằm cùng chỗ).
const NEXT_GUARD_MS = 350;

type Shift = { prs: NightPr[]; choices: Choice[]; isReading: boolean };

// Ca trực đêm Noel: nhận ca → 10 PR, mỗi PR một quyết định rồi thấy ngay chuyện gì xảy ra trên prod → tổng kết.
// Rút PR trong sự kiện bấm nút (không random lúc vẽ), không lưu gì: tải lại trang là ca mới.
export function NightShift({ locale }: { locale: Locale }) {
  const [shift, setShift] = useState<Shift | null>(null);

  const start = () => setShift((previous) => ({ prs: drawRound(Math.random, previous?.prs.map((pr) => pr.id)), choices: [], isReading: false }));
  const choose = (choice: Choice) => {
    if (!shift || shift.isReading) return;
    const choices = [...shift.choices, choice];
    setShift({ ...shift, choices, isReading: true });
    reportNight("night_shift_started");
    if (choices.length === shift.prs.length) reportNight("night_shift_finished");
  };
  const next = () => setShift((value) => value && { ...value, isReading: false });

  if (!shift) return <Intro locale={locale} onStart={start} />;
  if (shift.choices.length === shift.prs.length && !shift.isReading) return <Result locale={locale} prs={shift.prs} choices={shift.choices} onRestart={start} />;
  return <Desk locale={locale} shift={shift} onChoose={choose} onNext={next} />;
}

function Intro({ locale, onStart }: { locale: Locale; onStart: () => void }) {
  const t = nightStrings(locale);
  return (
    <div className="mx-auto max-w-[40rem] py-4 sm:py-8">
      <h1 className="text-title-sm text-balance text-foreground sm:text-title">{t.title}</h1>
      <p className="mt-3 text-lead text-pretty text-muted-foreground">{t.lead}</p>
      <dl aria-label={t.logLabel} className="mt-6 rounded-2xl border border-border bg-card px-4 py-3 font-mono text-meta leading-6">
        {t.log.map(([time, text]) => (
          <div key={time} className="flex gap-4">
            <dt className="shrink-0 tabular-nums text-muted-foreground">{time}</dt>
            <dd className="min-w-0 text-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      <Button type="button" size="lg" className="mt-6 max-sm:w-full" onClick={onStart}>
        {t.start}
        <ArrowRight />
      </Button>
      <p className="mt-4 text-ui text-muted-foreground pointer-coarse:hidden">{t.howKeys}</p>
      <p className="mt-4 hidden text-ui text-muted-foreground pointer-coarse:block">{t.howTouch}</p>
      <p className="mt-1 text-meta text-muted-foreground">{t.note}</p>
    </div>
  );
}

// Màn trực. Điện thoại: khung cao đúng phần dưới header, hai nút luôn ở đáy trong tầm ngón cái (thanh tab đáy của app ẩn nhờ
// data-focus-reader, cùng cơ chế với trình đọc câu hỏi). Chỗ cho phản hồi có sẵn nên nút không nhảy.
function Desk({ locale, shift, onChoose, onNext }: { locale: Locale; shift: Shift; onChoose: (choice: Choice) => void; onNext: () => void }) {
  const t = nightStrings(locale);
  const { prs, choices, isReading } = shift;
  const index = isReading ? choices.length - 1 : choices.length;
  const pr = prs[index];
  const choice = isReading ? choices[index] : null;
  const result = scoreShift(prs, choices);
  const isLast = index === prs.length - 1;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  const chosenAt = useRef(0);

  const choose = (value: Choice) => {
    chosenAt.current = performance.now();
    onChoose(value);
  };
  const { offset, leaning, handlers } = useSwipe(choose, !isReading);
  const next = () => {
    if (performance.now() - chosenAt.current >= NEXT_GUARD_MS) onNext();
  };

  // Nút vừa bấm biến mất sau mỗi bước: quyết xong thì tiêu điểm sang "PR tiếp theo", sang PR mới thì về tên PR.
  useEffect(() => {
    if (isReading) {
      nextRef.current?.focus({ preventScroll: true });
      // Máy thấp: phản hồi dài có thể nằm dưới nút dính đáy, kéo vừa đủ để đọc hết (scroll-mb chừa chỗ cho nút).
      feedbackRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else {
      headingRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [index, isReading]);

  useEffect(() => {
    if (isReading) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      // Ô nhập, menu hay hộp thoại (tìm kiếm) đang mở thì mũi tên là của chúng.
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=true], [role=listbox], [role=menu], [role=dialog]")) return;
      const value = event.key === "ArrowRight" ? "merge" : event.key === "ArrowLeft" ? "block" : null;
      if (!value) return;
      event.preventDefault();
      choose(value);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div data-focus-reader="" className="mx-auto flex min-h-[calc(100dvh-3.5rem-1.5rem)] max-w-[44rem] flex-col sm:min-h-[37rem]">
      <p className="sr-only">{t.title}</p>
      <StatusLine locale={locale} handled={choices.length} result={result} />

      <article
        key={pr.id}
        {...handlers}
        style={offset ? { transform: `translateX(${offset}px)` } : undefined}
        className={cn("fade-up mt-3 touch-pan-y overflow-clip rounded-2xl border bg-card", leaning === "merge" ? "border-success" : leaning === "block" ? "border-destructive" : "border-border")}
      >
        <div className="p-4">
          <p className="flex justify-between gap-3 text-meta text-muted-foreground">
            <span className="min-w-0 truncate font-mono">{t.author}</span>
            <span className="shrink-0 tabular-nums">{t.counter(index + 1, prs.length)}</span>
          </p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-1.5 text-item text-pretty text-foreground outline-none sm:text-subhead">
            {pr[locale].title}
          </h1>
        </div>
        <PrDiff pr={pr} t={t} />
      </article>

      <div ref={feedbackRef} className="scroll-mb-22">
        {choice && <Feedback locale={locale} pr={pr} choice={choice} />}
      </div>
      <div role="status" className="sr-only">
        {choice && feedbackText(locale, pr, choice)}
      </div>

      <div className="sticky bottom-0 mt-auto bg-background pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {choice ? (
          <Button ref={nextRef} type="button" size="lg" className="h-13 w-full" onClick={next}>
            {isLast ? t.finish : t.next}
            <ArrowRight />
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Button type="button" variant="outline" size="lg" className="h-13" aria-keyshortcuts="ArrowLeft" onClick={() => choose("block")}>
              <OctagonX className="text-destructive" />
              {t.block}
              <Key>←</Key>
            </Button>
            <Button type="button" variant="outline" size="lg" className="h-13" aria-keyshortcuts="ArrowRight" onClick={() => choose("merge")}>
              <GitMerge className="text-success" />
              {t.merge}
              <Key>→</Key>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Key({ children }: { children: string }) {
  return (
    <kbd aria-hidden className="ml-1 hidden rounded-md border border-border px-1.5 font-mono text-meta font-normal text-muted-foreground pointer-fine:inline">
      {children}
    </kbd>
  );
}

// Dòng trạng thái prod: giờ trực, prod còn ổn hay mấy sự cố, tổng tiền lỗ đang chạy.
function StatusLine({ locale, handled, result }: { locale: Locale; handled: number; result: ShiftResult }) {
  const t = nightStrings(locale);
  const isDown = result.merged > 0;
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl border bg-card px-4 py-2 font-mono text-meta transition-colors", isDown ? "border-destructive/50" : "border-border")}>
      <span className="tabular-nums text-foreground">
        <span className="sr-only">{t.clock} </span>
        {shiftClock(handled)}
      </span>
      <span className={cn("flex min-w-0 items-center gap-1.5", isDown ? "text-destructive" : "text-success")}>
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
        <span className="truncate">{isDown ? t.prodDown(result.merged) : t.prodOk}</span>
      </span>
      <span className="ml-auto shrink-0 text-muted-foreground">
        {t.loss} <TweenNumber value={result.loss} from={0} format={(value) => formatLoss(locale, value)} className={result.loss > 0 ? "font-semibold text-destructive" : "text-foreground"} />
      </span>
    </div>
  );
}

function feedbackHead(locale: Locale, pr: NightPr, choice: Choice) {
  const t = nightStrings(locale);
  return isRight(pr, choice) ? t.right[choice] : t.wrong[choice];
}

function feedbackText(locale: Locale, pr: NightPr, choice: Choice) {
  const t = nightStrings(locale);
  const loss = lossOf(pr, choice);
  return [`${feedbackHead(locale, pr, choice)}.`, loss > 0 && `${t.lost(formatLoss(locale, loss))}. ${pr[locale].outcome}`, pr[locale].why].filter(Boolean).join(" ");
}

function Feedback({ locale, pr, choice }: { locale: Locale; pr: NightPr; choice: Choice }) {
  const t = nightStrings(locale);
  const loss = lossOf(pr, choice);
  const Icon = loss === 0 ? Check : pr.isBad ? TriangleAlert : Moon;
  return (
    <div aria-hidden className={cn("fade-up mt-3 border-l-2 bg-card py-3 pr-4 pl-4", loss === 0 ? "border-success" : pr.isBad ? "border-destructive" : "border-warning")}>
      <p className="flex flex-wrap items-center gap-x-2 text-ui font-semibold text-foreground">
        <Icon className={cn("size-4 shrink-0", loss === 0 ? "text-success" : pr.isBad ? "text-destructive" : "text-warning")} />
        {feedbackHead(locale, pr, choice)}
        {loss > 0 && <span className={cn("ml-auto tabular-nums", pr.isBad ? "text-destructive" : "text-warning")}>{t.lost(formatLoss(locale, loss))}</span>}
      </p>
      {loss > 0 && <p className="mt-1.5 text-desc text-pretty text-foreground">{pr[locale].outcome}</p>}
      <p className="mt-1.5 text-desc text-pretty text-muted-foreground wrap-anywhere">{pr[locale].why}</p>
    </div>
  );
}

function Result({ locale, prs, choices, onRestart }: { locale: Locale; prs: NightPr[]; choices: Choice[]; onRestart: () => void }) {
  const t = nightStrings(locale);
  const { user } = useCurrentUser();
  const result = scoreShift(prs, choices);
  const topRef = useRef<HTMLElement>(null);
  const missed = prs.flatMap((pr, index) => (isRight(pr, choices[index]) ? [] : [{ pr, choice: choices[index], position: index + 1 }]));

  useEffect(() => {
    topRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);

  return (
    <div className="mx-auto max-w-[44rem] space-y-6 py-1 sm:py-4">
      <section ref={topRef} tabIndex={-1} aria-label={t.title} className="fade-up rounded-2xl border border-border bg-card p-5 outline-none sm:p-8">
        <ShiftSummary locale={locale} result={result} />
        <ShareRow locale={locale} result={result} onRestart={onRestart} />
      </section>

      <section aria-labelledby="night-missed" className="overflow-clip rounded-2xl border border-border bg-card">
        <h2 id="night-missed" className="p-5 text-subhead text-foreground sm:px-8 sm:pt-7">
          {t.missedTitle}
        </h2>
        {missed.length === 0 ? (
          <p className="px-5 pb-5 text-body text-muted-foreground sm:px-8 sm:pb-8">{t.missedNone}</p>
        ) : (
          <ol>
            {missed.map(({ pr, choice, position }) => (
              <li key={pr.id} className="border-t border-border p-5 sm:px-8 sm:py-6">
                <p className="flex flex-wrap gap-x-3 text-meta text-muted-foreground">
                  <span className="font-semibold tabular-nums text-foreground">#{position}</span>
                  <span>{choice === "merge" ? t.youMerged : t.youBlocked}</span>
                  <span className={cn("ml-auto tabular-nums", pr.isBad ? "text-destructive" : "text-warning")}>{t.lost(formatLoss(locale, pr.loss))}</span>
                </p>
                <h3 className="mt-1.5 text-item text-pretty text-foreground">{pr[locale].title}</h3>
                <div className="mt-3 border-x border-b border-border">
                  <PrDiff pr={pr} t={t} />
                </div>
                <p className="mt-3 text-body text-pretty text-foreground wrap-anywhere">{pr[locale].why}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 sm:p-8">
        <h2 className="text-subhead text-foreground">{t.ctaTitle}</h2>
        <p className="mt-1 max-w-prose text-body text-pretty text-muted-foreground">{t.ctaBody}</p>
        <Button asChild size="lg" className="mt-4 max-sm:w-full">
          <Link href={localePath(locale, "/level-test/quick/")}>
            {t.cta}
            <ArrowRight />
          </Link>
        </Button>
        {!user && (
          <p className="mt-3 text-ui text-muted-foreground">
            <Link href={localePath(locale, "/signup/")} className="font-semibold text-primary hover:underline">
              {t.signup}
            </Link>{" "}
            {t.signupNote}
          </p>
        )}
      </section>
    </div>
  );
}

// Điện thoại mở bảng chia sẻ của máy ngay trong lần chạm; còn lại chép link. Link chỉ chứa số lỗi và tiền lỗ.
function ShareRow({ locale, result, onRestart }: { locale: Locale; result: ShiftResult; onRestart: () => void }) {
  const t = nightStrings(locale);
  const { isCopied, copy } = useCopy();
  const url = absoluteUrl(`${shiftResultPath(locale, result)}?ref=${SHARE_REF}`);

  const copyLink = () => void copy(url).then((isOk) => !isOk && toast.error(t.copyFailed));
  const share = () => {
    reportNight("night_shift_shared");
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ text: t.shareText(rightAnswers(result), ROUND_TOTAL, result.loss > 0 ? formatLoss(locale, result.loss) : null), url }).catch((cause: unknown) => {
        // Người dùng tự đóng bảng chia sẻ thì thôi; trình duyệt không cho mở thì chép link.
        if (!(cause instanceof DOMException && cause.name === "AbortError")) copyLink();
      });
      return;
    }
    copyLink();
  };

  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-5">
      <Button type="button" size="lg" className="max-sm:w-full" onClick={share}>
        {isCopied ? <Check /> : <Share2 />}
        <span aria-live="polite">{isCopied ? t.copied : t.share}</span>
      </Button>
      <Button asChild variant="ghost" size="lg" className="text-muted-foreground max-sm:flex-1">
        <a href={shiftImagePath(locale, result)} download={`steelreed-night-shift-${formatShift(result)}.png`}>
          <Download />
          {t.image}
        </a>
      </Button>
      <Button type="button" variant="ghost" size="lg" className="text-muted-foreground max-sm:flex-1" onClick={onRestart}>
        <RotateCcw />
        {t.again}
      </Button>
    </div>
  );
}
