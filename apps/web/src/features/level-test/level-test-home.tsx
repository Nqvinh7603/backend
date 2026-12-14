"use client";

import { ArrowRight, Check, Clock, Code2, ListChecks, Loader2, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BandPanel, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Quiz } from "@/features/interview/deck";
import { QuizText } from "@/features/interview/quiz-screen";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { fetchEligibility, fetchLaunch } from "./api";
import { LevelHistory } from "./level-history";
import { currentPlan, eligibilityAs, levelLabel, waitUntil, type Eligibility } from "./scoring";
import { levelTestStrings } from "./strings";
import { TierCards } from "./tier-cards";

export type SampleQuestion = { title: string; quiz: Quiz };

// Trang giới thiệu (09/12/2026, phương án A "giới thiệu + thẻ hành động"): trái là hai vòng thi, luật phòng thi và so sánh
// gói; phải (từ lg) là thẻ hành động. Khách: một câu mẫu làm thử ngay (không tính điểm) + mời đăng ký. Thành viên: gói của
// họ, nút vào phòng thi (hay làm tiếp / ngày được làm lại), kết quả gần nhất, biểu đồ cấp độ (Pro).
// Dải navy đầu trang (14/12/2026, cùng ngôn ngữ trang Bài tập): tên, một câu, 3 con số của đề, nút tới thẻ hành động, và khung
// "Hai vòng" bên phải. Không có gì trong dải đổi sau /api/me.
export function LevelTestHome({ locale, sample }: { locale: Locale; sample: SampleQuestion | null }) {
  const t = levelTestStrings(locale);
  const { user, isLoading, viewAs } = useCurrentUser();
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [failed, setFailed] = useState(false);
  const [maxLaunched, setMaxLaunched] = useState(false);

  // Pro Max đã ra mắt thì ai cũng thấy thẻ Max, kể cả khách; nhân sự xem trước qua eligibility.maxVisible. Lỗi: giữ hai thẻ.
  useEffect(() => {
    let isCancelled = false;
    fetchLaunch()
      .then((value) => !isCancelled && setMaxLaunched(value.maxLaunched === true))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let isCancelled = false;
    fetchEligibility()
      .then((value) => !isCancelled && setEligibility(eligibilityAs(value, viewAs)))
      .catch(() => !isCancelled && setFailed(true));
    return () => {
      isCancelled = true;
    };
  }, [user, viewAs]);

  return (
    <>
      <HubBand
        labelledBy="lt-title"
        panel={
          <BandPanel tab={t.band.rounds} label={t.band.total}>
            <ol>
              {t.rounds.map((round, index) => (
                <li key={round.title} className="flex gap-3 border-b border-border px-4 py-4 last:border-b-0">
                  <span className="flex size-8 shrink-0 items-center justify-center bg-white/[0.08] text-foreground" aria-hidden="true">
                    {index === 0 ? <ListChecks className="size-4" /> : <Code2 className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-ui font-semibold text-foreground">{round.title}</h2>
                    <p className="mt-1 text-desc text-muted-foreground">{round.body}</p>
                    <p className="mt-2 flex items-center gap-1.5 text-meta font-semibold text-foreground">
                      <Clock className="size-3.5 text-muted-foreground" aria-hidden />
                      {round.meta}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </BandPanel>
        }
      >
        <BandTitle id="lt-title" title={t.title} lead={t.lead} />
        <BandStats>
          <BandStat label={t.band.questions}>20</BandStat>
          <BandStat label={t.band.seconds}>60</BandStat>
          <BandStat label={t.band.areas}>7</BandStat>
        </BandStats>
        <div className="mt-6">
          <Button asChild className="press">
            <a href="#lt-start">
              {t.band.start}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </a>
          </Button>
        </div>
      </HubBand>
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="lt-rules" className="border border-border bg-card p-5">
          <h2 id="lt-rules" className="flex items-center gap-2 text-ui font-semibold text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            {t.rulesTitle}
          </h2>
          <ul className="mt-3 space-y-2">
            {t.rules.map((rule) => (
              <li key={rule} className="flex items-start gap-2 text-body text-foreground">
                <Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
                {rule}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-meta text-muted-foreground">{t.honesty}</p>
        </section>

        <section aria-labelledby="lt-tiers">
          <h2 id="lt-tiers" className="text-subhead text-foreground">
            {t.tiersTitle}
          </h2>
          <TierCards locale={locale} maxVisible={maxLaunched || eligibility?.maxVisible === true} current={currentPlan(eligibility)} />
        </section>

        {eligibility && eligibility.history.length > 0 && (
          <section aria-labelledby="lt-history" className="border border-border bg-card p-5">
            <h2 id="lt-history" className="text-ui font-semibold text-foreground">
              {t.historyTitle}
            </h2>
            <div className="mt-3">{eligibility.tier === "pro" ? <LevelHistory locale={locale} points={eligibility.history} /> : <p className="text-meta text-muted-foreground">{t.historyPro}</p>}</div>
          </section>
        )}
      </div>

      <aside id="lt-start" className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20 lg:self-start">
        {isLoading ? (
          <div className="border border-border bg-card p-5 text-ui text-muted-foreground">{t.loading}</div>
        ) : !user ? (
          <GuestCard locale={locale} sample={sample} />
        ) : failed ? (
          <div className="border border-border bg-card p-5 text-ui text-muted-foreground">{t.error}</div>
        ) : !eligibility ? (
          <div className="flex items-center gap-2 border border-border bg-card p-5 text-ui text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t.loading}
          </div>
        ) : (
          <MemberCard locale={locale} eligibility={eligibility} />
        )}
      </aside>
      </div>
    </>
  );
}

function MemberCard({ locale, eligibility }: { locale: Locale; eligibility: Eligibility }) {
  const t = levelTestStrings(locale);
  // API chỉ trả nextStartAt khi còn phải chờ, nên không cần giờ hiện tại ở đây.
  const wait = waitUntil(eligibility, 0);
  const date = new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric" });
  const latest = eligibility.latest?.status === "done" ? eligibility.latest : null;
  return (
    <>
      <section className="border border-border bg-card p-5">
        <p className="text-meta font-semibold text-primary">{t.yourTier({ free: t.tierFree, pro: t.tierPro, max: t.tierMax }[currentPlan(eligibility) ?? "free"].name)}</p>
        {eligibility.openAttempt ? (
          <Button asChild size="lg" className="mt-4 h-12 w-full text-lead font-semibold">
            <Link href={localePath(locale, "/level-test/exam/")}>
              {t.resume}
              <ArrowRight />
            </Link>
          </Button>
        ) : eligibility.canStart ? (
          <Button asChild size="lg" className="mt-4 h-12 w-full text-lead font-semibold">
            <Link href={localePath(locale, "/level-test/exam/")}>
              {t.start}
              <ArrowRight />
            </Link>
          </Button>
        ) : (
          <div className="mt-3">
            <p className="text-body text-foreground">{t.limitReached}</p>
            {wait && <p className="mt-1 text-body text-muted-foreground">{t.nextAt(date.format(wait))}</p>}
            {eligibility.tier === "free" && (
              <Button asChild className="mt-4 w-full">
                <Link href={localePath(locale, "/pro/")}>{t.upgrade}</Link>
              </Button>
            )}
            {eligibility.tier === "pro" && !eligibility.max && eligibility.maxVisible && (
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link href={localePath(locale, "/pro/")}>{t.upgradeMax}</Link>
              </Button>
            )}
          </div>
        )}
      </section>
      {latest?.result && (
        <section className="border border-border bg-card p-5">
          <p className="text-meta text-muted-foreground">{t.latest}</p>
          <p className="mt-1 text-subhead text-foreground">
            {levelLabel(latest.result.level)} · <span className="tabular-nums">{latest.result.score}/100</span>
          </p>
          <Link href={`${localePath(locale, "/level-test/result/")}?id=${latest.id}`} className="mt-2 inline-flex items-center gap-1 text-ui font-semibold text-primary hover:underline">
            {t.viewResult}
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      )}
      <Button asChild variant="outline" className="w-full">
        <Link href={localePath(locale, "/level-test/leaderboard/")}>
          <Trophy />
          {t.leaderboard}
        </Link>
      </Button>
    </>
  );
}

// Khách: một câu mẫu chọn được ngay (đáp án câu free vốn công khai), rồi mời đăng ký để làm bài thật.
function GuestCard({ locale, sample }: { locale: Locale; sample: SampleQuestion | null }) {
  const t = levelTestStrings(locale);
  const [pick, setPick] = useState<number | null>(null);
  const next = encodeURIComponent(localePath(locale, "/level-test/"));
  return (
    <section className="border border-border bg-card p-5">
      <p className="text-meta font-semibold text-primary">{t.guestTitle}</p>
      {sample && (
        <div className="mt-3">
          <p className="text-meta text-muted-foreground">{t.guestSample}</p>
          <p className="mt-1 text-body font-semibold text-foreground">
            <QuizText text={sample.quiz.question} />
          </p>
          <div className="mt-3 grid gap-2">
            {sample.quiz.options.map((option, index) => {
              const isAnswer = index === sample.quiz.answer;
              const isPick = pick === index;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={pick !== null}
                  onClick={() => setPick(index)}
                  className={cn(
                    "border px-3 py-2 text-left text-ui transition-colors",
                    pick === null && "border-border-strong hover:border-primary hover:bg-primary/5",
                    pick !== null && isAnswer && "border-success bg-success-bg",
                    pick !== null && isPick && !isAnswer && "border-destructive bg-destructive/10",
                    pick !== null && !isAnswer && !isPick && "border-border text-muted-foreground",
                  )}
                >
                  <QuizText text={option} />
                </button>
              );
            })}
          </div>
          {pick !== null && (
            <p className="mt-3 text-meta text-foreground" aria-live="polite">
              <span className={cn("font-semibold", pick === sample.quiz.answer ? "text-success" : "text-destructive")}>{pick === sample.quiz.answer ? t.sampleRight : t.sampleWrong}</span> <QuizText text={sample.quiz.why} />
            </p>
          )}
        </div>
      )}
      <Button asChild size="lg" className="mt-5 w-full">
        <Link href={`${localePath(locale, "/signup/")}?next=${next}`}>
          {t.guestCta}
          <ArrowRight />
        </Link>
      </Button>
      <Button asChild variant="ghost" className="mt-2 w-full text-muted-foreground">
        <Link href={`${localePath(locale, "/login/")}?next=${next}`}>{t.guestLogin}</Link>
      </Button>
      <p className="mt-3 text-meta text-muted-foreground">{t.guestNote}</p>
    </section>
  );
}
