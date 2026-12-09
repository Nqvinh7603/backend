import { ArrowRight, ShieldCheck, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { levelLabel, resultPath } from "@/features/level-test/scoring";
import { getSharedResult } from "@/features/level-test/server/api";
import { levelTestStrings } from "@/features/level-test/strings";
import { isLocale, localePath } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang khoe kết quả Kiểm tra trình độ (/level-test/r/<id>/?ref=leveltest&by=<id>): cấp độ, điểm, dấu "Đã xác thực ✓" và
// hạng tuần nếu có; không có câu hỏi hay đáp án. og:image là /card/level-test/<lang>/<id> (1200×630). Không lập chỉ mục.
// Không dựng sẵn kết quả nào: Cache Components cần ít nhất một tham số nên dựng một mã không hợp lệ (luôn 404); kết quả
// thật render lần đầu khi có người mở rồi cache 5 phút (getSharedResult).
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ id: "_" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/level-test/r/[id]">): Promise<Metadata> {
  const { lang, id } = await params;
  if (!isLocale(lang)) return {};
  const result = await getSharedResult(id);
  if (!result) return { robots: { index: false } };
  const t = levelTestStrings(lang);
  const title = `${t.headline(levelLabel(result.level))} · ${result.score}/100${result.verified ? ` · ${t.verified}` : ""}`;
  const image = absoluteUrl(`/card/level-test/${lang}/${id}`);
  return {
    title,
    description: t.sharedLead,
    robots: { index: false, follow: true },
    openGraph: { type: "website", url: absoluteUrl(resultPath(lang, id)), title, description: t.sharedLead, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description: t.sharedLead, images: [image] },
  };
}

export default async function LevelTestSharedPage({ params }: PageProps<"/[lang]/level-test/r/[id]">) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const result = await getSharedResult(id);
  if (!result) notFound();
  const t = levelTestStrings(lang);
  const level = levelLabel(result.level);
  return (
    <PageBody className="max-w-[40rem]">
      <section className="mt-10 border border-border bg-card p-6 text-center sm:p-10">
        <p className="text-meta font-semibold text-primary">{t.cardEyebrow}</p>
        <p className="mt-3 text-display font-bold text-primary">{level}</p>
        <h1 className="mt-3 text-subhead text-balance text-foreground">{t.headline(level)}</h1>
        <p className="mt-2 text-lead tabular-nums text-foreground">{t.scoreLine(result.score)}</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-meta">
          {result.verified && (
            <span className="inline-flex items-center gap-1 border border-success/40 bg-success-bg px-2 py-0.5 font-semibold text-success">
              <ShieldCheck className="size-3.5" aria-hidden />
              {t.verified}
            </span>
          )}
          {result.weeklyRank && (
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <Trophy className="size-3.5 text-primary" aria-hidden />
              {t.weeklyRank(result.weeklyRank)}
            </span>
          )}
        </div>
        <p className="mx-auto mt-5 max-w-prose text-body text-muted-foreground">{t.sharedLead}</p>
        <Button asChild size="lg" className="mt-7">
          <Link href={localePath(lang, "/level-test/")}>
            {t.sharedCta}
            <ArrowRight />
          </Link>
        </Button>
      </section>
    </PageBody>
  );
}
