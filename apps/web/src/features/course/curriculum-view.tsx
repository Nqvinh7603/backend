import { Check, ChevronDown, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { CoursePart } from "./catalog/types";
import { CurriculumToggle } from "./curriculum-toggle";
import { formatHours, groupChapters, lessonCount, parseHours, totalHours } from "./curriculum";
import { coursePath } from "./gate";
import { courseStrings } from "./strings";
import type { ChapterInfo, CourseOutline } from "./types";

type Text = ReturnType<typeof courseStrings>["chapters"];
const LIST_ID = "course-curriculum";

// Lộ trình học: phần → chương → các mục trong chương. Chương mở ra tại chỗ, không cần mua mới xem được khoá dạy gì.
export function Curriculum({ locale, course, parts, openChapter }: { locale: Locale; course: CourseOutline; parts: CoursePart[]; openChapter?: number }) {
  const t = courseStrings(locale).chapters;
  const { chapters } = course;
  const hours = totalHours(chapters);
  const lessons = lessonCount(chapters);
  const facts = [t.count(chapters.length), lessons > 0 && t.lessons(lessons), hours && t.hours(formatHours(hours))].filter(Boolean).join(", ");
  return (
    <section aria-labelledby="chapters">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h2 id="chapters" className="scroll-mt-20 text-heading text-foreground">
            {t.title}
          </h2>
          <p className="mt-1 text-ui text-muted-foreground tabular-nums">{chapters.length ? facts : t.empty}</p>
        </div>
        {chapters.length > 0 && <CurriculumToggle target={LIST_ID} openAll={t.openAll} closeAll={t.closeAll} />}
      </div>
      {chapters.length > 0 && chapters.length < course.plannedChapters && <p className="mt-1 text-ui text-muted-foreground">{t.more(course.plannedChapters)}</p>}
      <ol id={LIST_ID} className="mt-4 grid gap-6">
        {groupChapters(chapters, parts).map((part, index) => (
          <li key={part.title} className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5">
              <div className="flex min-w-0 items-center gap-2">
                {part.logos.map((logo) => (
                  // eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image
                  <img key={logo.file} src={`/icons/logos/${logo.file}.svg`} alt="" width={24} height={24} className="size-6 shrink-0 object-contain" />
                ))}
                <h3 className="min-w-0 text-item text-foreground">{t.part(index + 1, part.title)}</h3>
              </div>
              <p className="text-meta text-muted-foreground tabular-nums">{[t.count(part.chapters.length), part.hours && t.hours(formatHours(part.hours))].filter(Boolean).join(", ")}</p>
            </div>
            <ol className="mt-2 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
              {part.chapters.map((chapter) => (
                <ChapterRow key={chapter.number} chapter={chapter} href={localePath(locale, coursePath(course.slug, chapter.number))} isOpen={chapter.number === openChapter} isFree={!!course.free} t={t} />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </section>
  );
}

function ChapterRow({ chapter, href, isOpen, isFree, t }: { chapter: ChapterInfo; href: string; isOpen: boolean; isFree: boolean; t: Text }) {
  const note = !chapter.published ? t.draft : chapter.done ? t.done : chapter.free && !isFree ? t.free : null;
  const hours = parseHours(chapter.duration);
  return (
    <li>
      <details open={isOpen} className="group">
        <summary className="grid cursor-pointer list-none grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-4 outline-none transition-colors hover:bg-item-hover focus-visible:inset-ring-2 focus-visible:inset-ring-ring sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="text-item text-muted-foreground tabular-nums">{chapter.number}</span>
          <span className="min-w-0">
            <span className="block text-item text-foreground wrap-anywhere">{chapter.title}</span>
            <span className="mt-1 flex flex-wrap gap-x-3 text-meta text-muted-foreground tabular-nums">
              {chapter.duration && <span>{hours ? t.hours(formatHours(hours)) : chapter.duration}</span>}
              {!!chapter.lessons?.length && <span>{t.lessons(chapter.lessons.length)}</span>}
              {note && <span className={cn("font-semibold", chapter.done ? "text-success" : "text-primary")}>{note}</span>}
            </span>
          </span>
          <span className="flex h-6 items-center gap-3 text-muted-foreground">
            {chapter.done ? <Check className="size-4 text-success" aria-hidden="true" /> : chapter.readable ? null : <LockKeyhole className="size-4" role="img" aria-label={isFree ? t.lockedFree : t.locked} />}
            <ChevronDown className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </span>
        </summary>
        <div className="pr-4 pb-5 pl-15 sm:pr-5 sm:pl-16">
          {chapter.summary && <p className="max-w-prose text-ui text-pretty text-foreground wrap-anywhere">{chapter.summary}</p>}
          {!!chapter.lessons?.length && (
            <ol className="mt-3 grid gap-x-8 gap-y-1.5 text-ui text-muted-foreground sm:grid-cols-2">
              {chapter.lessons.map((lesson, index) => (
                <li key={lesson} className="grid grid-cols-[1.5rem_minmax(0,1fr)]">
                  <span className="tabular-nums">{index + 1}</span>
                  <span className="min-w-0 wrap-anywhere">{lesson.replaceAll("`", "")}</span>
                </li>
              ))}
            </ol>
          )}
          <Link href={href} prefetch={false} className="mt-4 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
            {chapter.readable ? t.read(chapter.number) : t.unlock(chapter.number)}
          </Link>
        </div>
      </details>
    </li>
  );
}
