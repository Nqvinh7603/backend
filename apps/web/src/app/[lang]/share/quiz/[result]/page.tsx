import { ArrowRight, ListChecks } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { interviewGroup } from "@/features/interview/groups";
import { interviewStrings } from "@/features/interview/strings";
import { parseQuizResult, type QuizResult } from "@/features/share/quiz-result";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Trang khoe điểm trắc nghiệm (01/12/2026, kéo người dùng mới miễn phí): người làm xong Trắc nghiệm bấm "Khoe điểm",
// link /share/quiz/<đúng>-<tổng>-<nhóm>/ hiện ảnh điểm (og:image /card/quiz/…) khi dán lên Facebook, Zalo, Threads.
// Trang công khai, không lập chỉ mục (NOINDEX_PREFIXES), chỉ có điểm + hai lối vào: làm trắc nghiệm, xem câu free.
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  return [{ result: "8-10-all" }];
}

function describe(locale: Locale, result: QuizResult) {
  const t = interviewStrings(locale).share;
  return result.area === "all" ? t.allAreas : (interviewGroup(result.area)?.title[locale] ?? t.allAreas);
}

export async function generateMetadata({ params }: PageProps<"/[lang]/share/quiz/[result]">): Promise<Metadata> {
  const { lang, result } = await params;
  const parsed = isLocale(lang) ? parseQuizResult(result) : null;
  if (!isLocale(lang) || !parsed) return {};
  const t = interviewStrings(lang).share;
  const title = t.shareTitle(parsed.right, parsed.total, describe(lang, parsed));
  const image = absoluteUrl(`/card/quiz/${lang}/${result}`);
  return {
    title,
    description: t.pageBody,
    robots: { index: false, follow: true },
    openGraph: { type: "website", url: absoluteUrl(localePath(lang, `/share/quiz/${result}/`)), title, description: t.pageBody, images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, description: t.pageBody, images: [image] },
  };
}

export default async function ShareQuizPage({ params }: PageProps<"/[lang]/share/quiz/[result]">) {
  const { lang, result } = await params;
  const parsed = isLocale(lang) ? parseQuizResult(result) : null;
  if (!isLocale(lang) || !parsed) notFound();
  const t = interviewStrings(lang).share;
  return (
    <PageBody className="max-w-[40rem]">
      <section className="mt-10 border border-border bg-card p-6 text-center sm:p-10">
        <p className="text-display font-bold text-primary tabular-nums">
          {parsed.right}/{parsed.total}
        </p>
        <h1 className="mt-3 text-subhead text-balance text-foreground">{t.pageTitle(parsed.right, parsed.total, describe(lang, parsed))}</h1>
        <p className="mx-auto mt-3 max-w-prose text-body text-muted-foreground">{t.pageBody}</p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg">
            <Link href={localePath(lang, "/interview/quiz/")} prefetch={false}>
              <ListChecks />
              {t.tryQuiz}
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={localePath(lang, "/interview/")}>
              {t.browse}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </PageBody>
  );
}
