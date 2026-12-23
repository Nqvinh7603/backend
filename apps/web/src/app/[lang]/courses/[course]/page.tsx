import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { COURSE_SLUGS, isCourseSlug } from "@/features/course/gate";
import { CourseLanding } from "@/features/course/landing";
import { getOutline } from "@/features/course/server/api";
import { CourseSkeleton, CourseUnavailable } from "@/features/course/states";
import { courseStrings } from "@/features/course/strings";
import { isLocale } from "@/lib/i18n";

type Props = PageProps<"/[lang]/courses/[course]">;

export function generateStaticParams() {
  return COURSE_SLUGS.map((course) => ({ course }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = courseStrings(lang);
  return { title: t.metaTitle, description: t.metaDescription, robots: { index: false, follow: false } };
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
  if (outline.state === "not_found") notFound();
  return outline.state === "ok" ? <CourseLanding locale={lang} course={outline.data} /> : <CourseUnavailable locale={lang} />;
}
