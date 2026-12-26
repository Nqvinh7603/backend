import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CoursesIndex } from "@/features/course/courses-index";
import { COURSE_SLUGS, COURSES_PATH } from "@/features/course/gate";
import { getOutline } from "@/features/course/server/api";
import { CourseSkeleton, CourseUnavailable } from "@/features/course/states";
import { courseStrings } from "@/features/course/strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

type Props = PageProps<"/[lang]/courses">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = courseStrings(lang).index;
  return pageMetadata({ locale: lang, path: `${COURSES_PATH}/`, title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle });
}

// Danh sách khoá học (features/course/catalog). Giá, tiến độ và quyền đọc từ API ở mỗi lượt mở.
export default function CoursesPage({ params }: Props) {
  return (
    <Suspense fallback={<CourseSkeleton />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Pick<Props, "params">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const outlines = await Promise.all(COURSE_SLUGS.map((slug) => getOutline(slug)));
  const courses = outlines.flatMap((outline) => (outline.state === "ok" && outline.data.chapters.length > 0 ? [outline.data] : []));
  if (courses.length > 0) return <CoursesIndex locale={lang} courses={courses} />;
  if (outlines.some((outline) => outline.state === "unavailable")) return <CourseUnavailable locale={lang} />;
  notFound();
}
