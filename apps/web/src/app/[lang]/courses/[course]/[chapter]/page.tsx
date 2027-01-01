import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { courseContent } from "@/features/course/catalog";
import { chapterNumber, COURSE_SLUGS, coursePath, isCourseSlug } from "@/features/course/gate";
import { ChapterReader, LockedChapter } from "@/features/course/reader";
import { getChapter, getOutline, getPreview } from "@/features/course/server/api";
import { renderChapter } from "@/features/course/server/render";
import { CourseSkeleton, CourseUnavailable } from "@/features/course/states";
import { courseStrings } from "@/features/course/strings";
import { getSqlSchema } from "@/features/sql-practice/server/catalog";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = PageProps<"/[lang]/courses/[course]/[chapter]">;

// Dựng sẵn khung (chỉ khung chờ, không có chữ nào của chương) cho các số chương thường gặp; số lạ dựng lúc mở.
export function generateStaticParams() {
  return COURSE_SLUGS.flatMap((course) => Array.from({ length: 14 }, (_, index) => ({ course, chapter: String(index + 1) })));
}
export const instant = false;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, course, chapter } = await params;
  const number = chapterNumber(chapter);
  if (!isLocale(lang) || !isCourseSlug(course) || !number) return {};
  const t = courseStrings(lang);
  const content = courseContent(course, lang);
  const title = `${t.reader.chapter(number)}: ${content.title}`;
  // Chương 1 ai cũng đọc trọn được nên cho lập chỉ mục; chương khác chỉ là bản đọc thử.
  if (number === 1) return pageMetadata({ locale: lang, path: coursePath(course, 1), title, description: content.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: `/card/course/${lang}/${course}`, alt: content.title } });
  return { title, robots: { index: false, follow: false } };
}

// Đọc một chương. API trả chữ chỉ khi người này đọc được (chương 1, đã mua, gói Max đang chạy); 403 thì vẽ khung giá.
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
    const preview = await getPreview(course, number);
    const sample = preview.state === "ok" ? { opening: (await renderChapter(preview.data.opening, preview.data.diagrams)).html, question: (await renderChapter(preview.data.question, {})).html } : null;
    return <LockedChapter locale={lang} course={outline.data} chapter={info} sample={sample} sqlTables={sqlTables(sample?.opening)} />;
  }
  const { html, headings } = await renderChapter(text.data.body, text.data.diagrams);
  return <ChapterReader locale={lang} course={outline.data} chapter={text.data} html={html} headings={headings} sqlTables={sqlTables(html)} />;
}

// Khối SQL trong bài chạy trên dữ liệu mẫu của Luyện SQL, nên gợi ý khi gõ cũng lấy bảng và cột ở đó.
function sqlTables(html = "") {
  if (!html.includes("data-sql-block")) return [];
  return getSqlSchema().map(({ name, columns }) => ({ name, columns: columns.map((column) => ({ name: column.name, type: column.type })) }));
}
