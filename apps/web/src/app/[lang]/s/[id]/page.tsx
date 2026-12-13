import { ArrowRight, Check, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import type { LevelTestArea } from "@/features/level-test/scoring";
import { levelTestStrings } from "@/features/level-test/strings";
import { isFreeLevelCard, resultCardStrings, shareCtaPath, shareDeletedCtaPath, shareHeadline, shareImagePath, shareLevelLabel, shareLevelTestPath, shareLinkPath, sharePagePath, type ResultShare, type ShareArea } from "@/features/share/result-card";
import { getResultShare, SHARE_DELETED } from "@/features/share/server/result-api";
import { ShareActions } from "@/features/share/share-actions";
import { ShareOwnerDelete } from "@/features/share/share-owner-delete";
import { isLocale, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Thẻ kết quả công khai (/s/<mã>/?ref=share): một câu AI chấm (tên câu, điểm x/10, tối đa 2 ý đã nói) hoặc một bài Kiểm tra
// trình độ (cấp độ, điểm, điểm từng mảng nếu là bài Pro). Không có bài làm, email hay tên thật (trừ khi người chia sẻ đồng
// ý, dạng "Duy N."). og:image là /card/s/<mã> (1200×630). Không lập chỉ mục. Không dựng sẵn thẻ nào: dựng một mã không hợp
// lệ (luôn 404) cho Cache Components; thẻ thật render lần đầu khi có người mở rồi cache 5 phút (getResultShare).
// Chủ nhân xoá thẻ thì trang ghi "Thẻ này đã được chủ nhân xoá" kèm lời mời thử AI chấm. Thẻ Kiểm tra trình độ bản miễn
// phí chỉ có mảng yếu nhất (giữ bảng điểm từng mảng cho Pro) và có thêm lời mời "Bạn yếu nhất phần nào?" ngay dưới thẻ.
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ id: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/s/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!isLocale(lang)) return {};
  const share = await getResultShare(id);
  if (!share) return { robots: { index: false } };
  const t = resultCardStrings(lang);
  if (share === SHARE_DELETED) return { title: t.deletedTitle, robots: { index: false, follow: true } };
  const title = shareHeadline(lang, share);
  const description = share.aiGrade ? `${share.aiGrade.title} · ${t.aiLead}` : t.levelLead;
  const image = absoluteUrl(shareImagePath(id));
  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: { canonical: absoluteUrl(sharePagePath(lang, id)) },
    openGraph: { type: "website", url: absoluteUrl(sharePagePath(lang, id)), title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ResultSharePage({ params }: PageProps<"/[lang]/s/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const share = await getResultShare(id);
  if (!share) notFound();
  const t = resultCardStrings(lang);
  if (share === SHARE_DELETED) return <DeletedCard locale={lang} />;
  return (
    <PageBody className="max-w-[40rem]">
      <article className="mt-6 border border-border bg-card p-6 sm:mt-10 sm:p-8">
        <p className="text-meta font-semibold text-primary">{share.aiGrade ? t.aiEyebrow : t.levelEyebrow}</p>
        <h1 className="mt-2 text-subhead text-balance text-foreground wrap-anywhere">{shareHeadline(lang, share)}</h1>
        {share.aiGrade ? <AiGradeBody locale={lang} share={share} /> : <LevelBody locale={lang} share={share} />}
        <p className="mt-6 max-w-prose text-body text-muted-foreground">{share.aiGrade ? t.aiLead : t.levelLead}</p>
        <Button asChild size="lg" className="mt-5 max-sm:w-full">
          <Link href={shareCtaPath(lang, share)}>
            {share.aiGrade ? t.aiCta : t.levelCta}
            <ArrowRight />
          </Link>
        </Button>
      </article>
      {isFreeLevelCard(share) && (
        <Link href={shareLevelTestPath(lang)} className="group mt-3 flex min-w-0 items-center justify-between gap-3 border border-border bg-card px-5 py-4 transition-colors duration-200 hover:border-primary/50">
          <span className="min-w-0 text-ui text-foreground">
            <span className="font-semibold">{t.weakQuestion}</span> <span className="text-muted-foreground">{t.weakCta}</span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-primary" aria-hidden />
        </Link>
      )}
      <ShareActions locale={lang} url={absoluteUrl(shareLinkPath(lang, id))} image={shareImagePath(id)} fileName={`steelreed-${id}.png`} className="mt-4">
        <ShareOwnerDelete locale={lang} id={id} />
      </ShareActions>
    </PageBody>
  );
}

// Chủ nhân đã xoá thẻ: không còn kết quả, chỉ một lời mời thử AI chấm.
function DeletedCard({ locale }: { locale: Locale }) {
  const t = resultCardStrings(locale);
  return (
    <PageBody className="max-w-[40rem]">
      <article className="mt-6 border border-border bg-card p-6 sm:mt-10 sm:p-8">
        <h1 className="text-subhead text-balance text-foreground">{t.deletedTitle}</h1>
        <p className="mt-3 max-w-prose text-body text-muted-foreground">{t.deletedBody}</p>
        <Button asChild size="lg" className="mt-5 max-sm:w-full">
          <Link href={shareDeletedCtaPath(locale)}>
            {t.deletedCta}
            <ArrowRight />
          </Link>
        </Button>
      </article>
    </PageBody>
  );
}

function AiGradeBody({ locale, share }: { locale: Locale; share: ResultShare }) {
  const t = resultCardStrings(locale);
  const grade = share.aiGrade!;
  return (
    <>
      <p className="mt-4 text-ui font-semibold text-foreground wrap-anywhere">{grade.title}</p>
      <div className="mt-4 flex items-end gap-3">
        <span className="text-display font-bold leading-none text-primary tabular-nums">{grade.score}</span>
        <span className="pb-1 text-lead text-muted-foreground tabular-nums">/10</span>
        <span className={grade.passed ? "mb-1.5 border border-success/40 bg-success-bg px-2 py-0.5 text-meta font-semibold text-success" : "mb-1.5 border border-border px-2 py-0.5 text-meta font-semibold text-muted-foreground"}>{grade.passed ? t.passed : t.failed}</span>
      </div>
      <ScoreTicks score={grade.score} />
      {grade.strengths.length > 0 && (
        <div className="mt-5">
          <p className="text-meta font-semibold text-muted-foreground">{t.strengths}</p>
          <ul className="mt-2 grid gap-1.5">
            {grade.strengths.map((point) => (
              <li key={point} className="flex min-w-0 gap-2 text-ui text-foreground">
                <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                <span className="min-w-0 wrap-anywhere">{point}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

// Mười vạch, tô đến điểm đạt được.
function ScoreTicks({ score }: { score: number }) {
  return (
    <div className="mt-3 grid max-w-xs grid-cols-10 gap-1" aria-hidden>
      {Array.from({ length: 10 }, (_, index) => (
        <span key={index} className={index < score ? "h-1.5 bg-primary" : "h-1.5 bg-muted"} />
      ))}
    </div>
  );
}

function LevelBody({ locale, share }: { locale: Locale; share: ResultShare }) {
  const t = resultCardStrings(locale);
  const areaNames = levelTestStrings(locale).areas as Record<string, string>;
  const result = share.levelTest!;
  const rows: ShareArea[] = result.areas.length > 0 ? result.areas : result.weakArea ? [result.weakArea] : [];
  return (
    <>
      <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-2">
        <span className="text-display font-bold leading-none text-primary">{shareLevelLabel(result.level)}</span>
        <span className="pb-1 text-lead text-foreground tabular-nums">{t.scoreOf100(result.score)}</span>
        {result.verified && (
          <span className="mb-1.5 inline-flex items-center gap-1 border border-success/40 bg-success-bg px-2 py-0.5 text-meta font-semibold text-success">
            <ShieldCheck className="size-3.5" aria-hidden />
            {t.verified}
          </span>
        )}
      </div>
      {rows.length > 0 && (
        <div className="mt-6">
          <p className="text-meta font-semibold text-muted-foreground">{result.areas.length > 0 ? t.areas : t.weakArea}</p>
          <ul className="mt-2 grid gap-2.5">
            {rows.map((row) => (
              <li key={row.area} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                <span className="min-w-0 text-ui text-foreground wrap-anywhere">{areaNames[row.area as LevelTestArea] ?? row.area}</span>
                <span className="text-meta text-muted-foreground tabular-nums">
                  {row.correct}/{row.total}
                </span>
                <span className="col-span-2 h-1.5 bg-muted">
                  <span className="block h-full bg-primary" style={{ width: `${Math.max(0, Math.min(100, row.percent))}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
