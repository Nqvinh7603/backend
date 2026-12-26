import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { COURSES_PATH, SETUP_PATH } from "@/features/course/gate";
import { renderChapter } from "@/features/course/server/render";
import { SETUP_TEXT, setupGuide } from "@/features/course/setup";
import { SetupTabs } from "@/features/course/setup-tabs";
import { getStrings, isLocale, localePath, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/courses/setup">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = SETUP_TEXT[lang];
  return pageMetadata({ locale: lang, path: SETUP_PATH, title: t.title, description: t.description, siteName: getStrings(lang).siteTitle });
}

async function guides(locale: Locale) {
  "use cache";
  cacheLife("max");
  const source = setupGuide(locale);
  const [windows, macos, linux] = await Promise.all([source.windows, source.macos, source.linux].map(async (body) => (await renderChapter(body, {})).html));
  return { windows, macos, linux };
}

// Chuẩn bị máy, chung cho mọi khoá (features/course/setup.ts).
export default async function SetupPage({ params }: PageProps<"/[lang]/courses/setup">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = SETUP_TEXT[lang];
  return (
    <PageBody className="max-w-[70ch]">
      <Link href={localePath(lang, `${COURSES_PATH}/`)} prefetch={false} className="mb-4 inline-flex items-center gap-1 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t.back}
      </Link>
      <PageHeader title={t.title} lead={t.lead} className="mb-8" />
      <SetupTabs guides={await guides(lang)} names={t.os} label={t.pick} />
    </PageBody>
  );
}
