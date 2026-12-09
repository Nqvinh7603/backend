import { ArrowRight } from "lucide-react";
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

// Trang khoe kết quả Kiểm tra trình độ (/level-test/r/<id>/, link chia sẻ kèm ?ref=leveltest): chỉ cấp độ và điểm, không
// có câu hỏi hay đáp án. og:image là /card/level-test/<lang>/<id> (1200×630). Không lập chỉ mục (NOINDEX_PREFIXES).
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
  const title = t.headline(levelLabel(result.level), result.correct, result.total);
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
        <h1 className="mt-3 text-subhead text-balance text-foreground">{t.headline(level, result.correct, result.total)}</h1>
        <p className="mt-2 text-body tabular-nums text-muted-foreground">{t.scoreLine(result.correct, result.total, result.score)}</p>
        <p className="mx-auto mt-4 max-w-prose text-body text-muted-foreground">{t.sharedLead}</p>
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
