"use client";

import { ArrowRight, Check, Loader2, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { Button } from "@/components/ui/button";
import { ByAudience } from "@/features/auth/audience";
import { useCurrentUser } from "@/features/auth/current-user";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { fetchEligibility, fetchLaunch } from "./api";
import { LevelPicker } from "./level-dial";
import { LevelHistory } from "./level-history";
import { QUICK_TOTAL, quickTestPath } from "./quick";
import { quickStrings } from "./quick-strings";
import { currentPlan, eligibilityAs, levelLabel, waitUntil, type Eligibility } from "./scoring";
import { levelTestStrings } from "./strings";
import { TierCards } from "./tier-cards";

// Trang giới thiệu (09/12/2026, phương án A "giới thiệu + thẻ hành động"): trái là hai vòng thi, luật phòng thi và so sánh
// gói; phải (từ lg) là thẻ hành động. Khách: bài thử nhanh 8 câu không cần đăng nhập + mời đăng ký. Thành viên: gói của
// họ, nút vào phòng thi (hay làm tiếp / ngày được làm lại), kết quả gần nhất, biểu đồ cấp độ (Pro).
// Đầu trang (14/12/2026) có hai bản (22/12/2026: khách làm 8 câu trong 3 phút mà trang
// ghi "~45 phút cả hai vòng"). Khách: số liệu và nút của bài thử nhanh, khung phải so hai bài. Thành viên: bài 20 câu, hai
// vòng, như cũ. HTML server có sẵn bản khách: người từ link Threads bấm được ngay, chưa cần chờ JS.
// quickAreas: bài thử nhanh hỏi mấy mảng; 0 = không có bài thử (kho câu free không đủ 8 câu), khách chỉ được mời đăng ký.
export function LevelTestHome({ locale, quickAreas, hasMax = false }: { locale: Locale; quickAreas: number; hasMax?: boolean }) {
  const t = levelTestStrings(locale);
  const quick = quickStrings(locale);
  const hasQuick = quickAreas > 0;
  const { user, isLoading, viewAs } = useCurrentUser();
  const [eligibility, setEligibility] = useState<Eligibility | null>(null);
  const [failed, setFailed] = useState(false);
  const [maxLaunched, setMaxLaunched] = useState(hasMax);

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

  // Bài đầy đủ (hai vòng, 20 câu): sân khấu của thành viên, và của khách khi không có bài thử nhanh.
  const fullTests = <TestTiles title={`${t.band.rounds}, ${t.band.total}`} items={t.rounds} />;
  const fullIntro = (
    <StageIntro lead={t.lead} total={20} unit={t.band.questions} facts={`60 ${t.band.seconds}, 7 ${t.band.areas}.`}>
      <a href="#lt-start" className="ps-action press">
        {t.band.start}
        <ArrowRight className="size-5" aria-hidden="true" />
      </a>
    </StageIntro>
  );

  return (
    <StagePage>
      <PageStage labelledBy="lt-title" aside={<LevelPicker locale={locale} />}>
        <StageTitle id="lt-title" title={t.title} />
        <ByAudience
          guest={
            hasQuick ? (
              <StageIntro lead={quick.band.lead} total={QUICK_TOTAL} unit={quick.band.questions} facts={`${quick.band.minutesValue} ${quick.band.minutes}, ${quickAreas} ${quick.band.areas}.`}>
                <Link href={quickTestPath(locale)} className="ps-action press">
                  {quick.start}
                  <ArrowRight className="size-5" aria-hidden="true" />
                </Link>
              </StageIntro>
            ) : (
              fullIntro
            )
          }
          member={fullIntro}
        />
      </PageStage>
      <StageBody>
        <ByAudience guest={hasQuick ? <TestTiles title={quick.band.panel} items={quick.band.tests} /> : fullTests} member={fullTests} />
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="lt-rules" className="rounded-2xl border border-border bg-card p-5">
          <h2 id="lt-rules" className="flex items-center gap-2 text-ui font-semibold text-foreground">
            <ShieldCheck className="size-4 text-primary" aria-hidden />
            <ByAudience as="span" guest={hasQuick ? quick.band.rulesTitle : t.rulesTitle} member={t.rulesTitle} />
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
          <section aria-labelledby="lt-history" className="rounded-2xl border border-border bg-card p-5">
            <h2 id="lt-history" className="text-ui font-semibold text-foreground">
              {t.historyTitle}
            </h2>
            <div className="mt-3">{eligibility.tier === "pro" ? <LevelHistory locale={locale} points={eligibility.history} /> : <p className="text-meta text-muted-foreground">{t.historyPro}</p>}</div>
          </section>
        )}
      </div>

      <aside id="lt-start" className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <ByAudience guest={<GuestCard locale={locale} hasQuick={hasQuick} />} member={isLoading && <div className="rounded-2xl border border-border bg-card p-5 text-ui text-muted-foreground">{t.loading}</div>} />
        {!user ? null : failed ? (
          <div className="rounded-2xl border border-border bg-card p-5 text-ui text-muted-foreground">{t.error}</div>
        ) : !eligibility ? (
          <div className="flex items-center gap-2 rounded-2xl border border-border bg-card p-5 text-ui text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t.loading}
          </div>
        ) : (
          <MemberCard locale={locale} eligibility={eligibility} />
        )}
      </aside>
      </div>
      </StageBody>
    </StagePage>
  );
}

// Cột trái sân khấu: số câu thật lớn, câu dẫn, vài con số phụ và một nút.
function StageIntro({ lead, total, unit, facts, children }: { lead: string; total: number; unit: string; facts: string; children: ReactNode }) {
  return (
    <>
      <p className="mt-4 flex flex-wrap items-baseline gap-x-4">
        <span className="ps-big">{total}</span>
        <span className="ps-unit">{unit}</span>
      </p>
      <p className="ps-text">{lead}</p>
      <p className="ps-text">{facts}</p>
      <div className="mt-6">{children}</div>
    </>
  );
}

// Hai vòng của bài đầy đủ, hay hai bài kiểm tra (khách).
function TestTiles({ title, items }: { title: string; items: { title: string; body: string; meta: string }[] }) {
  const covers = ["docker-devops", "java-concurrency"] as const;
  return (
    <section aria-label={title} className="lt-tests">
      {items.map((item, index) => (
        <div key={item.title} data-nb-book={covers[index]} className="lt-test">
          <h2>{item.title}</h2>
          <p>{item.body}</p>
          <p>{item.meta}</p>
        </div>
      ))}
    </section>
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
      <section className="rounded-2xl border border-border bg-card p-5">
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
        <section className="rounded-2xl border border-border bg-card p-5">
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

// Khách: vào bài thử nhanh ngay, hoặc đăng ký để làm bài 20 câu có tính giờ.
function GuestCard({ locale, hasQuick }: { locale: Locale; hasQuick: boolean }) {
  const t = levelTestStrings(locale);
  const quick = quickStrings(locale);
  const next = encodeURIComponent(localePath(locale, "/level-test/"));
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      {hasQuick && (
        <>
          <h2 className="text-ui font-semibold text-foreground">{quick.cardTitle}</h2>
          <p className="mt-1 text-body text-muted-foreground">{quick.cardBody}</p>
          <Button asChild size="lg" className="mt-4 mb-5 w-full">
            <Link href={quickTestPath(locale)}>
              {quick.cardStart}
              <ArrowRight />
            </Link>
          </Button>
        </>
      )}
      <Button asChild size="lg" variant={hasQuick ? "outline" : "default"} className="w-full">
        <Link href={`${localePath(locale, "/signup/")}?next=${next}`}>{t.guestCta}</Link>
      </Button>
      <p className="mt-2 text-meta text-muted-foreground">{t.guestNote}</p>
      <Button asChild variant="ghost" className="mt-2 w-full text-muted-foreground">
        <Link href={`${localePath(locale, "/login/")}?next=${next}`}>{t.guestLogin}</Link>
      </Button>
    </section>
  );
}
