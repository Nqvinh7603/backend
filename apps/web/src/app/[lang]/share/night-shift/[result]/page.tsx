import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatLoss, nightShiftPath, parseShift, rightAnswers, ROUND_TOTAL, shiftImagePath, shiftResultPath } from "@/features/night-shift/game";
import { ShiftSummary } from "@/features/night-shift/shift-summary";
import { nightStrings } from "@/features/night-shift/strings";
import { isLocale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang chia sẻ một ca trực (/share/night-shift/<xấu đã merge>-<tốt chặn nhầm>-<tiền lỗ>/?ref=share): mọi giá trị nằm trong URL,
// parseShift chỉ nhận số tiền mà đúng chừng ấy lỗi cộng ra được, sai thì 404. Không lập chỉ mục (NOINDEX_PREFIXES).
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ result: "0-0-0" }];
}

// Hai cụm chữ đứng giữa câu tiêu đề: chỉ hạ chữ cái đầu, giữ nguyên "PR" và "B VND".
const inline = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export async function generateMetadata({ params }: PageProps<"/[lang]/share/night-shift/[result]">): Promise<Metadata> {
  const { lang, result: value } = await params;
  const result = isLocale(lang) ? parseShift(value) : null;
  if (!isLocale(lang) || !result) return { robots: { index: false } };
  const t = nightStrings(lang);
  const title = `${t.title}: ${inline(t.score(rightAnswers(result), ROUND_TOTAL))}, ${inline(t.imageLoss(formatLoss(lang, result.loss)))}`;
  const url = absoluteUrl(shiftResultPath(lang, result));
  const image = absoluteUrl(shiftImagePath(lang, result));
  return {
    title,
    description: t.sharedLead,
    robots: { index: false, follow: true },
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description: t.sharedLead, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description: t.sharedLead, images: [image] },
  };
}

export default async function SharedShiftPage({ params }: PageProps<"/[lang]/share/night-shift/[result]">) {
  const { lang, result: value } = await params;
  const result = isLocale(lang) ? parseShift(value) : null;
  if (!isLocale(lang) || !result) notFound();
  const t = nightStrings(lang);
  return (
    <PageBody className="max-w-[40rem]">
      <article className="border border-border bg-card p-5 sm:p-8">
        <ShiftSummary locale={lang} result={result} title={t.sharedTitle} />
        <p className="mt-6 max-w-prose border-t border-border pt-5 text-body text-pretty text-foreground">{t.sharedLead}</p>
        <Button asChild size="lg" className="mt-4 max-sm:w-full">
          <Link href={nightShiftPath(lang)}>
            {t.start}
            <ArrowRight />
          </Link>
        </Button>
        <p className="mt-2 text-meta text-muted-foreground">{t.note}</p>
      </article>
    </PageBody>
  );
}
