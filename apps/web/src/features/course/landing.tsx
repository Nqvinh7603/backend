import Link from "next/link";
import { BandTitle, HubBand } from "@/components/hub-band";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { BuyPanel } from "./buy-panel";
import { formatHours, totalHours } from "./curriculum";
import { Curriculum } from "./curriculum-view";
import { coursePath } from "./gate";
import { courseStrings } from "./strings";
import { continueChapter, doneCount, type CourseOutline } from "./types";
import { WalletDemo } from "./wallet-demo-view";

// Trang giới thiệu khoá học: dải đầu có cái ví chạy thật, dưới là kết quả, lộ trình từng chương và khung giá dính bên phải.
export function CourseLanding({ locale, course }: { locale: Locale; course: CourseOutline }) {
  const t = courseStrings(locale);
  const { chapters, access, priceVnd } = course;
  const done = doneCount(chapters);
  const isLearning = access.full || done > 0;
  const start = continueChapter(chapters);
  // Một dòng chữ thường thay cho hàng ô số: tiến độ (khi đang học), số chương đã có, giá (khi chưa mua).
  const hours = totalHours(chapters);
  const isComplete = chapters.length >= course.plannedChapters;
  const ready = isComplete ? [t.chapters.count(chapters.length), hours && t.chapters.hours(formatHours(hours))].filter(Boolean).join(", ") : `${chapters.length}/${course.plannedChapters} ${t.stats.chapters}`;
  const facts = [isLearning ? `${done}/${chapters.length} ${t.stats.done}` : ready, access.full ? ready : priceVnd === null ? t.notOnSale : `${formatVnd(priceVnd)} ${t.stats.price}`];
  return (
    <PageBody>
      <HubBand labelledBy="course-title" className="rounded-3xl border border-border" panel={<WalletDemo locale={locale} />}>
        <div className="my-auto">
          <BandTitle id="course-title" title={t.title} lead={t.lead} />
          {t.vietnameseOnly && <p className="mt-3 text-ui font-medium text-foreground">{t.vietnameseOnly}</p>}
          <p className="mt-4 text-ui text-foreground tabular-nums">{facts.join(", ")}</p>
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
          <section aria-labelledby="outcome">
            <h2 id="outcome" className="text-heading text-foreground">
              {t.outcome.title}
            </h2>
            <ul className="mt-4 grid gap-x-8 border-y border-border sm:grid-cols-2">
              {t.outcome.items.map((item) => (
                <li key={item.title} className="min-w-0 border-b border-border py-4 last:border-b-0 sm:nth-last-[-n+2]:border-b-0">
                  <h3 className="text-item text-foreground">{item.title}</h3>
                  <p className="mt-1 text-ui text-pretty text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-ui text-pretty text-foreground tabular-nums">{t.outcome.proof}</p>
          </section>
          <div className="mt-12">
            <Curriculum locale={locale} course={course} openChapter={start?.number} />
          </div>
          <section aria-labelledby="how" className="mt-12">
            <h2 id="how" className="text-heading text-foreground">
              {t.how.title}
            </h2>
            <ol className="mt-4 divide-y divide-border border-y border-border">
              {t.how.steps.map((step, index) => (
                <li key={step.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 py-4">
                  <span className="text-item text-muted-foreground tabular-nums" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-item text-foreground">{step.title}</h3>
                    <p className="mt-1 text-ui text-pretty text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="needs" className="mt-12">
            <h2 id="needs" className="text-heading text-foreground">
              {t.needs.title}
            </h2>
            <ul className="mt-4 grid list-disc gap-2 pl-5 text-ui text-pretty text-foreground marker:text-muted-foreground">
              {t.needs.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
        <aside aria-label={t.buy.title} className="order-first min-w-0 lg:order-none">
          <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20">
            <BuyPanel locale={locale} course={course} hasIncludes />
          </div>
        </aside>
      </div>
    </PageBody>
  );
}
