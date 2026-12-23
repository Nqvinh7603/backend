import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { interviewTotal } from "@/features/interview/server/catalog";
import { JdPage } from "@/features/jd/jd-page";
import { JD_PATH } from "@/features/jd/pitch";
import questions from "@/features/jd/questions.generated.json";
import { readJd } from "@/features/jd/read-jd";
import { buildSchedule, DEFAULT_DAYS, skillCounts, wantedFrom, type JdQuestionMap } from "@/features/jd/schedule";
import { jdStrings } from "@/features/jd/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

const map = questions as unknown as JdQuestionMap;

export async function generateMetadata({ params }: PageProps<"/[lang]/jd">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = jdStrings(lang);
  return pageMetadata({ locale: lang, path: JD_PATH, title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: `/card/jd/${lang}`, alt: t.title } });
}

// Dán JD, ra lịch ôn (features/jd): trang tĩnh, công khai. Server chỉ tính sẵn số câu của mỗi kỹ năng cho lưới chọn tay và số câu
// của lịch mẫu (ngày bắt đầu không đổi số câu, nên lấy một ngày bất kỳ).
export default async function JdRoute({ params }: PageProps<"/[lang]/jd">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sample = readJd(jdStrings(lang).sampleText);
  const { total } = buildSchedule(map, wantedFrom(sample.skills), { level: sample.level, days: DEFAULT_DAYS, today: "2026-12-23", locale: lang });
  return <JdPage locale={lang} counts={skillCounts(map)} total={await interviewTotal(lang)} sample={{ total, days: DEFAULT_DAYS }} />;
}
