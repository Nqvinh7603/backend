"use client";

import { ArrowRight, Check, Link2, Lock, Map as MapIcon, RotateCcw } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { ShareButton } from "@/features/share/share-button";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { barWidth, levelLabel, pointsToNext, sharePath, type AreaScore, type LevelTestResult } from "./scoring";
import { levelTestStrings } from "./strings";

// Kết quả bài Kiểm tra trình độ. Khách thấy cấp độ, điểm và một mảng yếu nhất, cộng lời mời đăng ký để mở báo cáo đầy đủ
// (điểm từng mảng, câu sai kèm link thẻ chốt, câu nên ôn tiếp). Ai cũng khoe được: link /level-test/r/<id>/?ref=leveltest
// chỉ có cấp độ và điểm. onShare: báo API lần chia sẻ đầu (đếm phễu), không chặn việc chép / mở bảng chia sẻ.
export function LevelTestResultView({ locale, id, result, isClaiming, onShare, onRestart }: { locale: Locale; id: string; result: LevelTestResult; isClaiming: boolean; onShare: () => void; onRestart: () => void }) {
  const t = levelTestStrings(locale);
  const level = levelLabel(result.level);
  const next = pointsToNext(result.score);
  const shareUrl = absoluteUrl(sharePath(locale, id));
  const { isCopied, copy } = useCopy();
  const unlockNext = encodeURIComponent(localePath(locale, "/level-test/"));

  return (
    <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <section aria-labelledby="level-result" className="border border-border bg-card p-6 sm:p-8">
          <p className="text-meta font-semibold text-primary">{t.resultEyebrow}</p>
          <h2 id="level-result" className="mt-2 text-title-sm text-foreground sm:text-title">
            {t.levelLine(level)}
          </h2>
          <p className="mt-2 text-lead tabular-nums text-foreground">{t.scoreLine(result.correct, result.total, result.score)}</p>
          <ScoreScale score={result.score} />
          <p className="mt-4 max-w-prose text-body text-muted-foreground">{t.levelHint[result.level]}</p>
          {next && <p className="mt-1 text-body text-muted-foreground">{t.toNext(next.points, levelLabel(next.level))}</p>}
          <div className="mt-6 border-t border-border pt-5">
            <p className="text-ui font-semibold text-foreground">{t.weakTitle}</p>
            {result.weakArea ? <AreaBar locale={locale} area={result.weakArea} /> : <p className="mt-1 text-body text-muted-foreground">{t.weakNone}</p>}
          </div>
        </section>

        {result.full ? (
          <>
            <section aria-labelledby="level-areas" className="border border-border bg-card p-6">
              <h3 id="level-areas" className="text-subhead text-foreground">
                {t.areasTitle}
              </h3>
              <ul className="mt-4 space-y-4">
                {result.areas.map((area) => (
                  <li key={area.area}>
                    <AreaBar locale={locale} area={area} />
                  </li>
                ))}
              </ul>
            </section>
            <section aria-labelledby="level-missed" className="border border-border bg-card p-6">
              <h3 id="level-missed" className="text-subhead text-foreground">
                {t.missedTitle}
              </h3>
              {result.missed.length === 0 ? (
                <p className="mt-3 text-body text-muted-foreground">{t.missedNone}</p>
              ) : (
                <ul className="mt-3 divide-y divide-border">
                  {result.missed.map((item) => (
                    <li key={item.slug} className="flex items-start justify-between gap-4 py-3">
                      <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className="min-w-0 text-body text-foreground hover:text-primary">
                        {locale === "vi" ? item.titleVi : item.titleEn}
                      </Link>
                      <span className="flex shrink-0 items-center gap-3">
                        <LevelMeter level={item.level} label={item.level === "mid" ? "Mid" : levelLabel(item.level)} className="max-sm:hidden" />
                        <span className={cn("text-meta", item.skipped ? "text-muted-foreground" : "text-destructive")}>{item.skipped ? t.skipped : t.wrong}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {result.next.length > 0 && (
              <section aria-labelledby="level-next" className="border border-border bg-card p-6">
                <h3 id="level-next" className="text-subhead text-foreground">
                  {t.nextTitle}
                </h3>
                <ul className="mt-3 divide-y divide-border">
                  {result.next.map((item) => (
                    <li key={item.slug} className="flex items-start justify-between gap-4 py-3">
                      <Link href={localePath(locale, `/interview/${item.topic}/${item.slug}/`)} prefetch={false} className="min-w-0 text-body text-foreground hover:text-primary">
                        {locale === "vi" ? item.titleVi : item.titleEn}
                      </Link>
                      <span className="shrink-0 text-meta text-muted-foreground">{t.areas[item.area]}</span>
                    </li>
                  ))}
                </ul>
                <Button asChild variant="outline" className="mt-4">
                  <Link href={localePath(locale, "/roadmap/")}>
                    <MapIcon />
                    {t.roadmap}
                  </Link>
                </Button>
              </section>
            )}
          </>
        ) : (
          <section aria-labelledby="level-unlock" className="border border-primary/30 bg-primary-light p-6">
            <h3 id="level-unlock" className="flex items-center gap-2 text-subhead text-foreground">
              <Lock className="size-4 text-primary" aria-hidden />
              {t.unlockTitle}
            </h3>
            {isClaiming ? (
              <p className="mt-2 text-body text-muted-foreground" aria-live="polite">
                {t.claiming}
              </p>
            ) : (
              <>
                <p className="mt-2 max-w-prose text-body text-muted-foreground">{t.unlockBody}</p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <Button asChild>
                    <Link href={`${localePath(locale, "/signup/")}?next=${unlockNext}`} prefetch={false}>
                      {t.unlockSignup}
                      <ArrowRight />
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href={`${localePath(locale, "/login/")}?next=${unlockNext}`} prefetch={false}>
                      {t.unlockLogin}
                    </Link>
                  </Button>
                </div>
              </>
            )}
          </section>
        )}
      </div>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:self-start">
        <section aria-labelledby="level-share" className="border border-border bg-card p-5">
          <h3 id="level-share" className="text-ui font-semibold text-foreground">
            {t.shareTitle}
          </h3>
          <p className="mt-1 text-meta text-muted-foreground">{t.shareBody}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onShare();
                void copy(shareUrl);
              }}
            >
              {isCopied ? <Check /> : <Link2 />}
              {isCopied ? t.copied : t.copyLink}
            </Button>
            <div onClickCapture={onShare}>
              <ShareButton locale={locale} url={shareUrl} title={t.shareText(level, result.correct, result.total)} />
            </div>
          </div>
        </section>
        <Button variant="ghost" className="text-muted-foreground" onClick={onRestart}>
          <RotateCcw />
          {t.again}
        </Button>
      </aside>
    </div>
  );
}

// Thang 0–100 với hai vạch ngưỡng (45 Middle, 75 Senior), chấm là điểm của người làm.
function ScoreScale({ score }: { score: number }) {
  return (
    <div className="mt-5 max-w-md" aria-hidden>
      <div className="relative h-2 bg-muted">
        <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${barWidth(score)}%` }} />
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
        <div className={cn("h-full", area.percent >= 75 ? "bg-success" : area.percent >= 45 ? "bg-primary" : "bg-destructive")} style={{ width: `${barWidth(area.percent)}%` }} />
      </div>
    </div>
  );
}
