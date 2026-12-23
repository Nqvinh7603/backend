import { Check, ChevronRight, LockKeyhole } from "lucide-react";
import Link from "next/link";
import { BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { BuyPanel } from "./buy-panel";
import { coursePath } from "./gate";
import { courseStrings } from "./strings";
import { continueChapter, doneCount, type ChapterInfo, type CourseOutline } from "./types";
import { WalletDemo } from "./wallet-demo-view";

// Trang giới thiệu khoá học: dải đầu có cái ví chạy thật, dưới là danh sách chương và khung giá dính bên phải.
export function CourseLanding({ locale, course }: { locale: Locale; course: CourseOutline }) {
  const t = courseStrings(locale);
  const { chapters, access, priceVnd } = course;
  const done = doneCount(chapters);
  const isLearning = access.full || done > 0;
  const start = continueChapter(chapters);
  return (
    <PageBody>
      <HubBand labelledBy="course-title" className="rounded-3xl border border-border" panel={<WalletDemo locale={locale} />}>
        <div className="my-auto">
          <BandTitle id="course-title" title={t.title} lead={t.lead} />
          {t.vietnameseOnly && <p className="mt-3 text-ui font-medium text-foreground">{t.vietnameseOnly}</p>}
          <BandStats className="grid-cols-2">
            <BandStat label={isLearning ? t.stats.done : t.stats.chapters}>{isLearning ? `${done}/${chapters.length}` : `${chapters.length}/${course.plannedChapters}`}</BandStat>
            {access.full ? <BandStat label={t.stats.chapters}>{`${chapters.length}/${course.plannedChapters}`}</BandStat> : <BandStat label={t.stats.price}>{priceVnd === null ? t.notOnSale : formatVnd(priceVnd)}</BandStat>}
          </BandStats>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {start && (
              <Button asChild size="lg">
                <Link href={localePath(locale, coursePath(course.slug, start.number))} prefetch={false}>
                  {isLearning ? t.continueAt(start.number) : t.readFree}
                </Link>
              </Button>
            )}
            <Button asChild size="lg" variant="ghost" className="text-foreground">
              <a href="#chapters">{t.seeChapters}</a>
            </Button>
          </div>
        </div>
      </HubBand>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <div className="min-w-0">
          <section aria-labelledby="chapters">
            <h2 id="chapters" className="scroll-mt-20 text-heading text-foreground">
              {t.chapters.title}
            </h2>
            <p className="mt-1 text-ui text-muted-foreground">{chapters.length ? t.chapters.lead(chapters.length, course.plannedChapters) : t.chapters.empty}</p>
            <ol className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card shadow-card">
              {chapters.map((chapter) => (
                <ChapterRow key={chapter.number} chapter={chapter} href={localePath(locale, coursePath(course.slug, chapter.number))} t={t.chapters} />
              ))}
            </ol>
          </section>
          <section aria-labelledby="how" className="mt-12">
            <h2 id="how" className="text-heading text-foreground">
              {t.how.title}
            </h2>
            <ol className="mt-4 grid gap-3 sm:grid-cols-3">
              {t.how.steps.map((step, index) => (
                <li key={step.title} className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card">
                  <span className="grid size-8 place-items-center rounded-lg bg-primary-light text-ui font-semibold text-primary tabular-nums" aria-hidden="true">
                    {index + 1}
                  </span>
                  <h3 className="mt-3 text-item text-foreground">{step.title}</h3>
                  <p className="mt-1 text-ui text-pretty text-muted-foreground">{step.body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-6 text-ui text-foreground">{t.how.needs}</p>
          </section>
        </div>
        <aside aria-label={t.buy.title} className="order-first min-w-0 lg:order-none">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20">
            <BuyPanel locale={locale} course={course} />
          </div>
        </aside>
      </div>
    </PageBody>
  );
}

function ChapterRow({ chapter, href, t }: { chapter: ChapterInfo; href: string; t: ReturnType<typeof courseStrings>["chapters"] }) {
  const note = !chapter.published ? t.draft : chapter.done ? t.done : chapter.free ? t.free : null;
  return (
    <li>
      <Link href={href} prefetch={false} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-4 outline-none transition-colors hover:bg-item-hover focus-visible:inset-ring-2 focus-visible:inset-ring-ring sm:px-5">
        <span className={cn("text-item tabular-nums", chapter.done ? "text-success" : "text-primary")}>{chapter.number}</span>
        <span className="min-w-0">
          <span className="block text-item text-foreground wrap-anywhere group-hover:text-primary">{chapter.title}</span>
          {chapter.summary && <span className="mt-1 block text-ui text-pretty text-muted-foreground wrap-anywhere">{chapter.summary}</span>}
          <span className="mt-1 flex flex-wrap gap-x-3 text-meta text-muted-foreground">
            {chapter.duration && <span className="tabular-nums">{chapter.duration}</span>}
            {note && <span className={cn("font-semibold", chapter.done ? "text-success" : "text-primary")}>{note}</span>}
          </span>
        </span>
        <span className="flex h-6 items-center text-muted-foreground">
          {chapter.done ? <Check className="size-4 text-success" aria-hidden="true" /> : chapter.readable ? <ChevronRight className="size-4" aria-hidden="true" /> : <LockKeyhole className="size-4" role="img" aria-label={t.locked} />}
        </span>
      </Link>
    </li>
  );
}
