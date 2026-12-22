import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shiftCoverPath } from "@/features/night-shift/game";
import { NightShift } from "@/features/night-shift/night-shift";
import { nightStrings } from "@/features/night-shift/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata({ params }: PageProps<"/[lang]/night-shift">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = nightStrings(lang);
  return pageMetadata({ locale: lang, path: "/night-shift/", title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: shiftCoverPath(lang), alt: t.metaTitle } });
}

// Trò chơi Ca trực đêm Noel (features/night-shift): trang tĩnh, công khai, không cần đăng nhập. Lề hẹp hơn PageBody để cả PR lẫn
// hai nút vừa một màn điện thoại.
export default async function NightShiftPage({ params }: PageProps<"/[lang]/night-shift">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <div className="px-4 pt-3 pb-3 sm:px-8 sm:py-8">
      <NightShift locale={lang} />
    </div>
  );
}
