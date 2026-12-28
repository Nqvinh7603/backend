import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { courseContent } from "./catalog";
import { CourseSpecimen } from "./course-specimen";
import { formatHours, totalHours } from "./curriculum";
import { coursePath, isCourseSlug, SETUP_PATH } from "./gate";
import { courseStrings } from "./strings";
import { doneCount, type CourseOutline } from "./types";

// Trang danh sách khoá học: mỗi khoá một mục, bên cạnh là thứ người học làm ra (course-specimen.tsx). Khoá chưa có chương nào thì không hiện.
export function CoursesIndex({ locale, courses }: { locale: Locale; courses: CourseOutline[] }) {
  const t = courseStrings(locale);
  return (
    <PageBody className="min-h-dvh">
      <PageHeader title={t.index.title} lead={t.index.lead} />
      <ul className="mt-10">
        {courses.map((course) => (
          <CourseCard key={course.slug} locale={locale} course={course} />
        ))}
      </ul>
      <p className="border-t border-border pt-6 text-ui text-pretty text-muted-foreground">
        {t.index.setupBody}{" "}
        <Link href={localePath(locale, SETUP_PATH)} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
          {t.index.setup}
        </Link>
      </p>
    </PageBody>
  );
}

function CourseCard({ locale, course }: { locale: Locale; course: CourseOutline }) {
  const t = courseStrings(locale);
  if (!isCourseSlug(course.slug)) return null;
  const content = courseContent(course.slug, locale);
  const href = localePath(locale, coursePath(course.slug));
  const hours = totalHours(course.chapters);
  const done = doneCount(course.chapters);
  const facts = [t.chapters.count(course.chapters.length), hours && t.chapters.hours(formatHours(hours)), done > 0 && `${done}/${course.chapters.length} ${t.stats.done}`].filter(Boolean).join(", ");
  const price = course.free ? t.index.free : course.access.owned ? t.index.owned : course.priceVnd === null ? t.notOnSale : formatVnd(course.priceVnd);
  return (
    <li className="border-t border-border pt-8 pb-12">
      <article aria-labelledby={`course-${course.slug}`} className="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-6 lg:grid-cols-2 lg:items-center">
        <div className="min-w-0">
          <h2 id={`course-${course.slug}`} className="text-title-sm text-balance text-foreground">
            {content.title}
          </h2>
          <p className="mt-2 max-w-prose text-lead text-pretty text-muted-foreground">{content.pitch}</p>
          <ol className="mt-4 text-ui leading-7 text-foreground">
            {content.parts.map((part) => (
              <li key={part.title}>{part.title}</li>
            ))}
          </ol>
          <p className="mt-3 text-ui text-muted-foreground tabular-nums">{facts}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Button asChild size="lg">
              <Link href={href} prefetch={false} aria-label={`${t.index.open}: ${content.title}`}>
                {t.index.open}
              </Link>
            </Button>
            <p className="text-subhead text-foreground tabular-nums">
              {price}
              {!course.free && !course.access.owned && course.priceVnd !== null && course.priceVnd < course.listPriceVnd && <s className="ml-2 text-ui font-normal text-muted-foreground">{formatVnd(course.listPriceVnd)}</s>}
            </p>
          </div>
        </div>
        <CourseSpecimen locale={locale} slug={course.slug} />
      </article>
    </li>
  );
}
