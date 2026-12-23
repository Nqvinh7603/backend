import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { chapterNumber, COURSE_SLUGS, isCourseSlug } from "@/features/course/gate";
import { ChapterReader, LockedChapter } from "@/features/course/reader";
import { getChapter, getOutline } from "@/features/course/server/api";
import { renderChapter } from "@/features/course/server/render";
import { CourseSkeleton, CourseUnavailable } from "@/features/course/states";
import { courseStrings } from "@/features/course/strings";
import { isLocale } from "@/lib/i18n";

type Props = PageProps<"/[lang]/courses/[course]/[chapter]">;

// Dựng sẵn khung (chỉ khung chờ, không có chữ nào của chương) cho các số chương thường gặp; số lạ dựng lúc mở.
export function generateStaticParams() {
  return COURSE_SLUGS.flatMap((course) => Array.from({ length: 14 }, (_, index) => ({ course, chapter: String(index + 1) })));
}
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, chapter } = await params;
  const number = chapterNumber(chapter);
  if (!isLocale(lang) || !number) return {};
  const t = courseStrings(lang);
  return { title: `${t.reader.chapter(number)} · ${t.metaTitle}`, robots: { index: false, follow: false } };
}

// Đọc một chương. API trả chữ chỉ khi người này đọc được (chương 1, đã mua, Max 3 / 12 tháng); 403 thì vẽ khung giá.
export default function ChapterPage({ params }: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { lang, course, chapter } = await params;
  const number = chapterNumber(chapter);
  if (!isLocale(lang) || !isCourseSlug(course) || !number) notFound();
  const [outline, text] = await Promise.all([getOutline(course), getChapter(course, number)]);
  if (outline.state === "not_found" || text.state === "not_found") notFound();
  if (outline.state !== "ok" || text.state === "unavailable") return <CourseUnavailable locale={lang} />;
  if (text.state === "forbidden") {
    const info = outline.data.chapters.find((item) => item.number === number);
    if (!info) notFound();
    return <LockedChapter locale={lang} course={outline.data} chapter={info} />;
  }
  const { html, headings } = await renderChapter(text.data.body, text.data.diagrams);
  return <ChapterReader locale={lang} course={outline.data} chapter={text.data} html={html} headings={headings} />;
}
