import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { yearStrings } from "@/features/year-2026/strings";
import { parseYear, titleOf, yearImagePath, yearPath, yearResultPath } from "@/features/year-2026/year";
import { YearSheet } from "@/features/year-2026/year-sheet";
import { isLocale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang chia sẻ một kết quả (/share/nam-2026/<phiên bản>-<hex>/?ref=share): mọi thứ nằm trong URL, không đọc máy chủ. URL hỏng thì về
// màn mở của trò chơi. Không lập chỉ mục (NOINDEX_PREFIXES).
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ result: "1-000" }];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/share/nam-2026/[result]">): Promise<Metadata> {
  const { lang, result } = await params;
  const mask = isLocale(lang) ? parseYear(result) : null;
  if (!isLocale(lang) || mask === null) return { robots: { index: false } };
  const t = yearStrings(lang);
  const text = t.titles[titleOf(mask)];
  const title = t.sharedTitle(text.name);
  const url = absoluteUrl(yearResultPath(lang, mask));
  const image = absoluteUrl(yearImagePath(lang, "og", mask));
  return {
    title,
    description: text.line,
    robots: { index: false, follow: true },
    alternates: { canonical: url },
    openGraph: { type: "website", url, title, description: text.line, images: [{ url: image, width: 1200, height: 630, alt: title }] },
    twitter: { card: "summary_large_image", title, description: text.line, images: [image] },
  };
}

export default async function SharedYearPage({ params }: PageProps<"/[lang]/share/nam-2026/[result]">) {
  const { lang, result } = await params;
  if (!isLocale(lang)) notFound();
  const mask = parseYear(result);
  if (mask === null) redirect(yearPath(lang));
  const t = yearStrings(lang);
  return (
    <div className="px-4 py-3 sm:px-8 sm:py-8">
      <div className="mx-auto max-w-[32rem]">
        <YearSheet locale={lang} mask={mask} />
        <p className="mt-5 text-lead text-pretty text-foreground">{t.sharedLead}</p>
        <Button asChild size="lg" className="mt-3 max-sm:w-full">
          <Link href={yearPath(lang)}>{t.sharedStart}</Link>
        </Button>
      </div>
    </div>
  );
}
