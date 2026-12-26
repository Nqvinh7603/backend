import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { courseContent } from "@/features/course/catalog";
import { COURSE_SLUGS, coursePath, isCourseSlug } from "@/features/course/gate";
import { CourseLanding } from "@/features/course/landing";
import { getOutline } from "@/features/course/server/api";
import { CourseSkeleton, CourseUnavailable } from "@/features/course/states";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = PageProps<"/[lang]/courses/[course]">;

export function generateStaticParams() {
  return COURSE_SLUGS.map((course) => ({ course }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, course } = await params;
  if (!isLocale(lang) || !isCourseSlug(course)) return {};
  const t = courseContent(course, lang);
  return pageMetadata({ locale: lang, path: coursePath(course), title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: `/card/course/${lang}/${course}`, alt: t.title } });
}

// Khoá học (features/course): proxy đã chặn người chưa thấy được; giá, quyền và tiến độ đọc từ API ở mỗi lượt mở.
export default function CoursePage({ params }: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { lang, course } = await params;
  if (!isLocale(lang) || !isCourseSlug(course)) notFound();
  const outline = await getOutline(course);
  // Khoá đã khai báo mà chưa có chương nào: chưa có gì để xem.
  if (outline.state === "not_found" || (outline.state === "ok" && outline.data.chapters.length === 0)) notFound();
  return outline.state === "ok" ? <CourseLanding locale={lang} slug={course} course={outline.data} /> : <CourseUnavailable locale={lang} />;
}
