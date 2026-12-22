"use client";

import { ArrowRight, Check, Clock, Code2, ListChecks, Loader2, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BandPanel, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { ByAudience } from "@/features/auth/audience";
import { useCurrentUser } from "@/features/auth/current-user";
import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { fetchEligibility, fetchLaunch } from "./api";
import { LevelHistory } from "./level-history";
import { QUICK_TOTAL, quickTestPath } from "./quick";
import { quickStrings } from "./quick-strings";
import { currentPlan, eligibilityAs, levelLabel, waitUntil, type Eligibility } from "./scoring";
import { levelTestStrings } from "./strings";
import { TierCards } from "./tier-cards";

// Trang giới thiệu (09/12/2026, phương án A "giới thiệu + thẻ hành động"): trái là hai vòng thi, luật phòng thi và so sánh
// gói; phải (từ lg) là thẻ hành động. Khách: bài thử nhanh 8 câu không cần đăng nhập + mời đăng ký. Thành viên: gói của
// họ, nút vào phòng thi (hay làm tiếp / ngày được làm lại), kết quả gần nhất, biểu đồ cấp độ (Pro).
// Dải navy đầu trang (14/12/2026, cùng ngôn ngữ trang Bài tập) có hai bản (22/12/2026: khách làm 8 câu trong 3 phút mà trang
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

  // Bài đầy đủ (hai vòng, 20 câu): dải đầu trang của thành viên, và của khách khi không có bài thử nhanh.
  const fullPanel = <TestsPanel tab={t.band.rounds} label={t.band.total} items={t.rounds} />;
  const fullIntro = (
    <BandIntro lead={t.lead} stats={[["20", t.band.questions], ["60", t.band.seconds], ["7", t.band.areas]]}>
      <a href="#lt-start">
        {t.band.start}
        <ArrowRight data-icon="inline-end" aria-hidden="true" />
      </a>
    </BandIntro>
  );

  return (
    <>
      <HubBand labelledBy="lt-title" panel={<ByAudience className="grid min-w-0" guest={hasQuick ? <TestsPanel tab={quick.band.panel} items={quick.band.tests} /> : fullPanel} member={fullPanel} />}>
        <BandTitle id="lt-title" title={t.title} />
        <ByAudience
          guest={
            hasQuick ? (
              <BandIntro lead={quick.band.lead} stats={[[String(QUICK_TOTAL), quick.band.questions], [quick.band.minutesValue, quick.band.minutes], [String(quickAreas), quick.band.areas]]}>
                <Link href={quickTestPath(locale)}>
                  {quick.start}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </BandIntro>
            ) : (
              fullIntro
            )
          }
          member={fullIntro}
        />
      </HubBand>
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="lt-rules" className="border border-border bg-card p-5">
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
          <section aria-labelledby="lt-history" className="border border-border bg-card p-5">
            <h2 id="lt-history" className="text-ui font-semibold text-foreground">
              {t.historyTitle}
            </h2>
            <div className="mt-3">{eligibility.tier === "pro" ? <LevelHistory locale={locale} points={eligibility.history} /> : <p className="text-meta text-muted-foreground">{t.historyPro}</p>}</div>
          </section>
        )}
      </div>

      <aside id="lt-start" className="min-w-0 scroll-mt-20 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <ByAudience guest={<GuestCard locale={locale} hasQuick={hasQuick} />} member={isLoading && <div className="border border-border bg-card p-5 text-ui text-muted-foreground">{t.loading}</div>} />
        {!user ? null : failed ? (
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

// Câu dẫn, ba con số và nút của dải đầu trang. Con: một link (Button asChild).
function BandIntro({ lead, stats, children }: { lead: string; stats: [value: string, label: string][]; children: ReactNode }) {
  return (
    <>
      <p className="mt-2 max-w-prose text-lead text-muted-foreground">{lead}</p>
      <BandStats>
        {stats.map(([value, label]) => (
          <BandStat key={label} label={label}>
            {value}
          </BandStat>
        ))}
      </BandStats>
      <div className="mt-6">
        <Button asChild className="press">
          {children}
        </Button>
      </div>
    </>
  );
}

// Khung phải của dải: hai vòng của bài đầy đủ, hay hai bài kiểm tra (khách). Dòng đầu trắc nghiệm, dòng sau có code.
function TestsPanel({ tab, label, items }: { tab: string; label?: string; items: { title: string; body: string; meta: string }[] }) {
  return (
    <BandPanel tab={tab} label={label}>
      <ol>
        {items.map((item, index) => (
          <li key={item.title} className="flex gap-3 border-b border-border px-4 py-4 last:border-b-0">
            <span className="flex size-8 shrink-0 items-center justify-center bg-white/[0.08] text-foreground" aria-hidden="true">
              {index === 0 ? <ListChecks className="size-4" /> : <Code2 className="size-4" />}
            </span>
            <div className="min-w-0">
              <h2 className="text-ui font-semibold text-foreground">{item.title}</h2>
              <p className="mt-1 text-desc text-muted-foreground">{item.body}</p>
              <p className="mt-2 flex items-center gap-1.5 text-meta font-semibold text-foreground">
                <Clock className="size-3.5 text-muted-foreground" aria-hidden />
                {item.meta}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </BandPanel>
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

// Khách: vào bài thử nhanh ngay, hoặc đăng ký để làm bài 20 câu có tính giờ.
function GuestCard({ locale, hasQuick }: { locale: Locale; hasQuick: boolean }) {
  const t = levelTestStrings(locale);
  const quick = quickStrings(locale);
  const next = encodeURIComponent(localePath(locale, "/level-test/"));
  return (
    <section className="border border-border bg-card p-5">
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
