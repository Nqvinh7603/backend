"use client";

import { ArrowRight, BookOpen, CalendarCheck, Check, Link2, Map as MapIcon, ShieldAlert, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { TweenNumber } from "@/components/ui/tween-number";
import { Mascot } from "@/features/companion/mascot";
import { OptInCard } from "@/features/account/optin-prompt";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ResultShareDialog } from "@/features/share/result-share-dialog";
import { ShareButton } from "@/features/share/share-button";
import { SimulationLinks } from "@/features/simulations/simulation-links";
import { QuizText } from "@/features/interview/quiz-screen";
import { planStrings } from "@/features/plan/strings";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { fetchReview, shareAttempt } from "./api";
import { barWidth, isResultId, levelLabel, pointsToNext, questionLevelLabel, sharePath, type AreaScore, type Review } from "./scoring";
import { levelTestStrings } from "./strings";

// Kết quả (09/12/2026, phương án B "thẻ kết quả + báo cáo"): thẻ đầu là cấp độ cỡ lớn, tổng điểm, dấu Đã xác thực, thang
// Junior–Middle–Senior và mảng yếu nhất (ai cũng có). Bài Pro thêm điểm từng mảng, mọi câu sai kèm lựa chọn của bạn, đáp án
// đúng, lời giải thích và thẻ chốt, rồi lộ trình ôn (câu nên ôn, bài viết nền, mô phỏng). Bài Free: bảng mời Pro.
// Cột phải (từ lg): khoe kết quả (chép link, chia sẻ, "Thách bạn làm thử") và hạng tuần.
export function ResultScreen({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  const id = useSearchParams().get("id") ?? "";
  const [review, setReview] = useState<Review | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isResultId(id)) return;
    let isCancelled = false;
    fetchReview(locale, id)
      .then((value) => !isCancelled && setReview(value))
      .catch(() => !isCancelled && setFailed(true));
    return () => {
      isCancelled = true;
    };
  }, [id, locale]);

  if (!isResultId(id) || failed) return <p className="mt-8 text-ui text-muted-foreground">{t.error}</p>;
  if (!review?.attempt.result) return <ResultSkeleton label={t.loading} />;
  const result = review.attempt.result;
  const level = levelLabel(result.level);
  const next = pointsToNext(result.score);
  return (
    <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="lt-result" className="border border-border bg-card p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-meta font-semibold text-primary">{t.resultEyebrow}</p>
            {result.verified ? (
              <span className="inline-flex items-center gap-1 border border-success/40 bg-success-bg px-2 py-0.5 text-meta font-semibold text-success">
                <ShieldCheck className="size-3.5" aria-hidden />
                {t.verified}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 border border-border-strong px-2 py-0.5 text-meta text-muted-foreground" title={t.notVerifiedHint}>
                <ShieldAlert className="size-3.5" aria-hidden />
                {t.notVerified}
              </span>
            )}
            {review.weeklyRank && (
              <span className="inline-flex items-center gap-1 text-meta font-semibold text-foreground">
                <Trophy className="size-3.5 text-primary" aria-hidden />
                {t.weeklyRank(review.weeklyRank)}
              </span>
            )}
          </div>
          {/* Khoảnh khắc thưởng: điểm đếm lên, cấp độ lộ ra, Otto chúc mừng bên cạnh (chỉ transform/opacity, chỗ đứng có sẵn). */}
          <div className="mt-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h1 id="lt-result" className="reveal text-title-sm text-foreground sm:text-display" style={{ animationDelay: "480ms" }}>
                {level}
              </h1>
              <p className="mt-1 text-lead text-foreground">
                <TweenNumber value={result.score} format={(value) => t.scoreLine(Math.round(value))} duration={720} />
              </p>
            </div>
            <span className="reveal shrink-0" style={{ animationDelay: "640ms" }}>
              <Mascot mood="cheer" className="size-14 sm:size-16" />
            </span>
          </div>
          <ScoreScale score={result.score} />
          <div className="mt-4 space-y-1 text-body tabular-nums text-muted-foreground">
            <p>{t.mcqLine(result.mcqCorrect, review.attempt.total, result.mcqScore)}</p>
            {result.codeScore !== null && <p>{result.codeTotal ? t.codeLine(result.codePassed ?? 0, result.codeTotal, result.codeScore) : t.codeNone}</p>}
          </div>
          <p className="mt-4 max-w-prose text-body text-muted-foreground">{t.levelHint[result.level]}</p>
          {next && <p className="mt-1 text-body text-muted-foreground">{t.toNext(next.points, levelLabel(next.level))}</p>}
          {!result.verified && <p className="mt-3 max-w-prose text-meta text-muted-foreground">{t.notVerifiedHint}</p>}
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-ui font-semibold text-foreground">{t.weakTitle}</p>
            {result.weakArea ? <AreaBar locale={locale} area={result.weakArea} /> : <p className="mt-1 text-body text-muted-foreground">{t.weakNone}</p>}
          </div>
        </section>

        <PlanCta locale={locale} />

        <OptInCard locale={locale} source="level_test" />

        {review.full ? <FullReport locale={locale} review={review} /> : <ProUpsell locale={locale} />}
      </div>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <ShareCard locale={locale} id={review.attempt.id} level={level} score={result.score} />
        <Button asChild variant="outline" className="w-full">
          <Link href={localePath(locale, "/level-test/leaderboard/")}>
            <Trophy />
            {t.leaderboard}
          </Link>
        </Button>
      </aside>
    </div>
  );
}

// Lộ trình ôn cấp tốc (/me/plan/): xếp câu theo ngày tới buổi phỏng vấn, mảng yếu vừa thấy lên trước.
function PlanCta({ locale }: { locale: Locale }) {
  const t = planStrings(locale);
  return (
    <section aria-labelledby="lt-plan-cta" className="flex flex-wrap items-center justify-between gap-4 border border-border bg-card p-5 sm:p-6">
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="lt-plan-cta" className="text-item text-foreground">
          {t.fromLevelTest}
        </h2>
        <p className="mt-1 text-desc text-muted-foreground">{t.fromLevelTestBody}</p>
      </div>
      <Button asChild>
        <Link href={localePath(locale, "/me/plan/")}>
          <CalendarCheck />
          {t.fromLevelTest}
        </Link>
      </Button>
    </section>
  );
}

function FullReport({ locale, review }: { locale: Locale; review: Review }) {
  const t = levelTestStrings(locale);
  return (
    <>
      <section aria-labelledby="lt-areas" className="border border-border bg-card p-6">
        <h2 id="lt-areas" className="text-subhead text-foreground">
          {t.areasTitle}
        </h2>
        <ul className="mt-4 space-y-4">
          {review.areas.map((area) => (
            <li key={area.area}>
              <AreaBar locale={locale} area={area} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="lt-missed" className="border border-border bg-card p-6">
        <h2 id="lt-missed" className="text-subhead text-foreground">
          {t.missedTitle}
        </h2>
        {review.missed.length === 0 ? (
          <p className="mt-3 text-body text-muted-foreground">{t.missedNone}</p>
        ) : (
          <ol className="mt-4 space-y-6">
            {review.missed.map((item) => (
              <li key={item.position} className="border-t border-border pt-5 first:border-t-0 first:pt-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted-foreground">
                  <span className="font-semibold tabular-nums text-foreground">#{item.position + 1}</span>
                  <LevelMeter level={item.level} label={questionLevelLabel(item.level)} />
                  <span>{t.areas[item.area]}</span>
                  {(item.picked === null || item.timedOut) && <span>· {item.timedOut ? t.timedOut : t.skipped}</span>}
                </div>
                <p className="mt-2 text-body font-semibold text-foreground">
                  <QuizText text={item.question} />
                </p>
                <ul className="mt-3 grid gap-1.5">
                  {item.options.map((option, slot) => (
                    <li key={slot} className={cn("flex items-start gap-2 border px-3 py-2 text-body", slot === item.right ? "border-success bg-success-bg" : slot === item.picked ? "border-destructive bg-destructive/10" : "border-border text-muted-foreground")}>
                      <span className="w-24 shrink-0 text-meta font-semibold">{slot === item.right ? t.rightPick : slot === item.picked ? t.yourPick : ""}</span>
                      <span className="min-w-0">
                        <QuizText text={option} />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-body text-foreground">
                  <QuizText text={item.why} />
                </p>
                <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className="mt-2 inline-flex items-center gap-1.5 text-ui font-semibold text-primary hover:underline">
                  <BookOpen className="size-4" aria-hidden />
                  {t.readCard}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="lt-plan" className="border border-border bg-card p-6">
        <h2 id="lt-plan" className="text-subhead text-foreground">
          {t.planTitle}
        </h2>
        {review.next.length > 0 && (
          <>
            <h3 className="mt-4 text-ui font-semibold text-foreground">{t.planQuestions}</h3>
            <ul className="mt-2 divide-y divide-border">
              {review.next.map((item) => (
                <li key={item.slug} className="flex items-start justify-between gap-4 py-2.5">
                  <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className="min-w-0 text-body text-foreground hover:text-primary">
                    {locale === "vi" ? item.titleVi : item.titleEn}
                  </Link>
                  <span className="shrink-0 text-meta text-muted-foreground">{t.areas[item.area]}</span>
                </li>
              ))}
            </ul>
          </>
        )}
        {review.missed.some((item) => item.posts.length > 0) && (
          <>
            <h3 className="mt-5 text-ui font-semibold text-foreground">{t.planPosts}</h3>
            <ul className="mt-2 divide-y divide-border">
              {uniquePosts(review).map((post) => (
                <li key={post.href} className="py-2.5">
                  <Link href={post.href} className="text-body text-foreground hover:text-primary">
                    {post.title}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {review.postSlugs.length > 0 && <SimulationBlock locale={locale} posts={review.postSlugs} />}
        <Button asChild variant="outline" className="mt-5">
          <Link href={localePath(locale, "/roadmap/")}>
            <MapIcon />
            {t.roadmap}
          </Link>
        </Button>
      </section>
    </>
  );
}

function SimulationBlock({ locale, posts }: { locale: Locale; posts: string[] }) {
  const t = levelTestStrings(locale);
  return (
    <div className="mt-5">
      <h3 className="text-ui font-semibold text-foreground">{t.planSimulations}</h3>
      <SimulationLinks locale={locale} posts={posts} className="mt-2" />
    </div>
  );
}

function uniquePosts(review: Review) {
  const seen = new Set<string>();
  return review.missed.flatMap((item) => item.posts).filter((post) => !seen.has(post.href) && Boolean(seen.add(post.href))).slice(0, 8);
}

function ProUpsell({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale);
  return (
    <section aria-labelledby="lt-pro" className="border border-primary/30 bg-primary-light p-6">
      <h2 id="lt-pro" className="flex items-center gap-2 text-subhead text-foreground">
        <Sparkles className="size-4 text-primary" aria-hidden />
        {t.proTitle}
      </h2>
      <p className="mt-2 max-w-prose text-body text-muted-foreground">{t.proBody}</p>
      <Button asChild className="mt-4">
        <Link href={localePath(locale, "/pro/")}>
          {t.proCta}
          <ArrowRight />
        </Link>
      </Button>
    </section>
  );
}

function ShareCard({ locale, id, level, score }: { locale: Locale; id: string; level: string; score: number }) {
  const t = levelTestStrings(locale);
  const url = absoluteUrl(sharePath(locale, id));
  const { isCopied, copy } = useCopy();
  const [isMarked, setMarked] = useState(false);
  const mark = () => {
    if (isMarked) return;
    setMarked(true);
    void shareAttempt(id).catch(() => undefined);
  };
  return (
    <section aria-labelledby="lt-share" className="border border-border bg-card p-5">
      <h2 id="lt-share" className="text-ui font-semibold text-foreground">
        {t.shareTitle}
      </h2>
      <p className="mt-1 text-meta text-muted-foreground">{t.shareBody}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          // Nhắc một lần sau khi kết quả lộ xong: phồng nhẹ rồi về, không lặp.
          className="pulse-once"
          style={{ animationDelay: "1200ms" }}
          onClick={() => {
            mark();
            void copy(`${t.shareText(level, score)} ${url}`);
          }}
        >
          {isCopied ? <Check /> : <Link2 />}
          {isCopied ? t.copied : t.challenge}
        </Button>
        <div onClickCapture={mark}>
          <ShareButton locale={locale} url={url} title={t.shareText(level, score)} />
        </div>
        <ResultShareDialog locale={locale} source={{ kind: "level_test", attempt: id }} trigger="image" />
      </div>
      <button type="button" className="mt-3 text-meta text-muted-foreground hover:text-primary" onClick={() => (mark(), void copy(url))}>
        {t.copyLink}
      </button>
    </section>
  );
}

// Thang 0–100 với hai vạch ngưỡng (45 Middle, 75 Senior).
function ScoreScale({ score }: { score: number }) {
  return (
    <div className="mt-5 max-w-md" aria-hidden>
      <div className="relative h-2 bg-muted">
        <div className="bar-grow absolute inset-y-0 left-0 bg-primary" style={{ width: `${barWidth(score)}%` }} />
        <span className="absolute inset-y-[-3px] w-px bg-foreground/40" style={{ left: "45%" }} />
        <span className="absolute inset-y-[-3px] w-px bg-foreground/40" style={{ left: "75%" }} />
      </div>
      <div className="relative mt-1.5 h-4 text-caption text-muted-foreground">
        <span className="absolute left-0">Junior</span>
        <span className="absolute -translate-x-1/2" style={{ left: "45%" }}>
          Middle
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: "75%" }}>
          Senior
        </span>
      </div>
    </div>
  );
}

function AreaBar({ locale, area }: { locale: Locale; area: AreaScore }) {
  const t = levelTestStrings(locale);
  return (
    <div className="mt-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-body text-foreground">{t.areas[area.area]}</span>
        <span className="shrink-0 text-meta tabular-nums text-muted-foreground">
          {t.areaScore(area.correct, area.total)} · {area.percent}%
        </span>
      </div>
      <div className="mt-1.5 h-2 bg-muted" role="img" aria-label={`${t.areas[area.area]}: ${area.percent}%`}>
        <div className={cn("bar-grow h-full", area.percent >= 75 ? "bg-success" : area.percent >= 45 ? "bg-primary" : "bg-destructive")} style={{ width: `${barWidth(area.percent)}%` }} />
      </div>
    </div>
  );
}

// Khung chờ kết quả: cùng dáng thẻ kết quả (cấp độ, điểm, thang) và cột chia sẻ; cao ít nhất một màn hình để chân trang
// không lọt vào khung nhìn rồi bị đẩy đi khi báo cáo (dài hơn) tới (CLS).
function ResultSkeleton({ label }: { label: string }) {
  return (
    <div className="mt-8 grid min-h-dvh grid-cols-1 content-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]" role="status" aria-label={label}>
      <div className="border border-border bg-card p-6 sm:p-8">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-10 w-48" />
        <Skeleton className="mt-3 h-5 w-32" />
        <Skeleton className="mt-6 h-2 max-w-md" />
        <Skeleton className="mt-6 h-4 w-3/4" />
        <Skeleton className="mt-2 h-4 w-1/2" />
      </div>
      <div className="h-40 border border-border bg-card p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-3 h-3 w-48" />
        <Skeleton className="mt-6 h-9 w-40" />
      </div>
    </div>
  );
}
