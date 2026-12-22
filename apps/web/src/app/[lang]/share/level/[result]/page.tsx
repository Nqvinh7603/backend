import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { parseQuickResult, QUICK_TOTAL, quickImagePath, quickResultPath, quickTestPath } from "@/features/level-test/quick";
import { QuickResultSummary } from "@/features/level-test/quick-result";
import { quickStrings } from "@/features/level-test/quick-strings";
import { levelLabel } from "@/features/level-test/scoring";
import { isLocale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang chia sẻ bài thử nhanh (/share/level/<cấp>-<điểm>-<mạnh>-<yếu>/?ref=share): mọi giá trị nằm trong URL và chỉ nhận đúng danh
// sách cho phép (parseQuickResult), sai thì 404. Luôn ghi "ước lượng, chưa xác thực". Không lập chỉ mục (NOINDEX_PREFIXES).
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ result: "middle-6-java-jvm" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/share/level/[result]">): Promise<Metadata> {
  const { lang, result: value } = await params;
  const result = isLocale(lang) ? parseQuickResult(value) : null;
  if (!isLocale(lang) || !result) return { robots: { index: false } };
  const t = quickStrings(lang);
  const title = `${t.imageEyebrow}: ${levelLabel(result.level)}, ${t.score(result.score, QUICK_TOTAL).toLowerCase()}`;
  const description = `${t.label}. ${t.sharedLead}`;
  const url = absoluteUrl(quickResultPath(lang, result));
  const image = absoluteUrl(quickImagePath(lang, result));
  return {
    title,
    description,
    robots: { index: false, follow: true },
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SharedQuickResultPage({ params }: PageProps<"/[lang]/share/level/[result]">) {
  const { lang, result: value } = await params;
  const result = isLocale(lang) ? parseQuickResult(value) : null;
  if (!isLocale(lang) || !result) notFound();
  const t = quickStrings(lang);
  return (
    <PageBody className="max-w-[40rem]">
      <article className="border border-border bg-card p-5 sm:p-8">
        <QuickResultSummary locale={lang} result={result} title={t.sharedTitle} />
        <p className="mt-5 max-w-prose text-body text-muted-foreground">{t.sharedLead}</p>
        <Button asChild size="lg" className="mt-5 max-sm:w-full">
          <Link href={quickTestPath(lang)}>
            {t.sharedCta}
            <ArrowRight />
          </Link>
        </Button>
        <p className="mt-2 text-meta text-muted-foreground">{t.sharedNote}</p>
      </article>
    </PageBody>
  );
}
