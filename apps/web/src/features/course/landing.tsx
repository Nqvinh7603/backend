import Link from "next/link";
import { BandTitle, HubBand } from "@/components/hub-band";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { BuyPanel } from "./buy-panel";
import { courseContent } from "./catalog";
import { formatHours, totalHours } from "./curriculum";
import { Curriculum } from "./curriculum-view";
import { DiffDemo, ReviewDemo } from "./diff-demo";
import { coursePath, type CourseSlug, SETUP_PATH } from "./gate";
import { JoinButton } from "./join-button";
import { JoinPanel } from "./join-panel";
import { CourseProduct } from "./product";
import { courseStrings } from "./strings";
import { continueChapter, doneCount, hasJoined, type CourseOutline } from "./types";
import { WalletDemo } from "./wallet-demo-view";

// Hình bấm được ở dải đầu, mỗi khoá một hình.
const DEMOS: Record<CourseSlug, typeof WalletDemo> = { ewallet: WalletDemo, git: DiffDemo, review: ReviewDemo };

// Trang giới thiệu khoá học: học xong làm được gì, cần gì trước, các chương, cách học, giá. Màn rộng thì khung giá dính bên phải.
export function CourseLanding({ locale, slug, course }: { locale: Locale; slug: CourseSlug; course: CourseOutline }) {
  const t = courseStrings(locale);
  const content = courseContent(slug, locale);
  const Demo = DEMOS[slug];
  const { chapters, access, priceVnd } = course;
  const done = doneCount(chapters);
  const isJoined = hasJoined(course);
  // Khoá miễn phí: ai cũng thấy nút tham gia. Khoá trả phí: người đã có quyền đọc mà chưa vào học lần nào.
  const canJoin = !isJoined && (!!course.free || access.full);
  const isLearning = (isJoined && access.full) || done > 0;
  const start = continueChapter(chapters);
  // Một dòng chữ thường thay cho hàng ô số: tiến độ (khi đang học), số chương đã có, giá (khi chưa mua).
  const hours = totalHours(chapters);
  const isComplete = chapters.length >= course.plannedChapters;
  const ready = isComplete ? [t.chapters.count(chapters.length), hours && t.chapters.hours(formatHours(hours))].filter(Boolean).join(", ") : `${chapters.length}/${course.plannedChapters} ${t.stats.chapters}`;
  // Có quyền đọc mà chưa vào học thì phần sau trùng phần đầu, chỉ ghi một lần.
  const facts = [...new Set([isLearning ? `${done}/${chapters.length} ${t.stats.done}` : ready, access.full && !course.free ? ready : course.free ? t.freeCourse : priceVnd === null ? t.notOnSale : `${formatVnd(priceVnd)} ${t.stats.price}`]), ...(course.learners ? [t.learners(course.learners)] : [])];
  // Mỗi trang một nút tô đậm: nút ở dải đầu. Đã học xong chương miễn phí mà chưa mua thì nút mua là nút chính.
  const isBuyMain = !course.free && !access.full && done > 0 && priceVnd !== null && Boolean(course.plan);
  const panel = (
    <aside aria-label={course.free ? t.join.title : t.buy.title} className="min-w-0 lg:order-last">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20">
        {!course.free && !access.owned && <h2 className="mb-3 text-item text-foreground">{t.buy.title}</h2>}
        {course.free ? (
          <JoinPanel locale={locale} slug={slug} isJoined={isJoined} path={coursePath(slug, start?.number ?? 1)} variant="outline" />
        ) : (
          <BuyPanel locale={locale} course={course} includes={content.includes} variant={isBuyMain ? "default" : "outline"} />
        )}
      </div>
    </aside>
  );
  return (
    <PageBody>
      <HubBand labelledBy="course-title" className="overflow-visible [&>div]:p-0 lg:[&_h1]:text-display" panel={<Demo locale={locale} />}>
        <div className="my-auto">
          <BandTitle id="course-title" title={content.title} lead={content.lead} />
          {t.vietnameseOnly && <p className="mt-3 text-ui font-medium text-foreground">{t.vietnameseOnly}</p>}
          <p className="mt-4 text-ui text-foreground tabular-nums">{facts.join(", ")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {start && canJoin && <JoinButton slug={slug} path={coursePath(slug, start.number)} locale={locale} />}
            {start && !canJoin && (
              <Button asChild size="lg" variant={isBuyMain ? "outline" : "default"}>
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
        {/* Màn hẹp: giá và nút mua đứng ngay sau dải đầu. Khoá miễn phí đã có nút tham gia ở dải đầu nên khung nằm cuối. */}
        {!course.free && panel}
        <div className="min-w-0">
          <section aria-labelledby="outcome">
            <h2 id="outcome" className="text-heading text-foreground">
              {t.outcomeTitle}
            </h2>
            <ul className="mt-4 grid gap-x-8 border-y border-border sm:grid-cols-2">
              {content.outcome.items.map((item) => (
                <li key={item.title} className="min-w-0 border-b border-border py-4 last:border-b-0 sm:nth-last-[-n+2]:border-b-0">
                  <h3 className="text-item text-foreground">{item.title}</h3>
                  <p className="mt-1 text-ui text-pretty text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
            {content.product?.place === "outcome" && <CourseProduct product={content.product} />}
            {content.outcome.proof && <p className="mt-6 text-ui text-pretty text-foreground tabular-nums">{content.outcome.proof}</p>}
          </section>
          <section aria-labelledby="needs" className="mt-12">
            <h2 id="needs" className="text-heading text-foreground">
              {t.needsTitle}
            </h2>
            <ul className="mt-4 grid list-disc gap-2 pl-5 text-ui text-pretty text-foreground marker:text-muted-foreground">
              {content.needs.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <Link href={localePath(locale, SETUP_PATH)} prefetch={false} className="mt-4 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.setupLink}
            </Link>
          </section>
          <div className="mt-12">
            <Curriculum locale={locale} course={course} parts={content.parts} openChapter={start?.number} />
          </div>
          <section aria-labelledby="how" className="mt-12">
            <h2 id="how" className="text-heading text-foreground">
              {t.howTitle}
            </h2>
            <ol className="mt-4 divide-y divide-border border-y border-border">
              {content.steps.map((step, index) => (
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
            {content.product?.place === "how" && <CourseProduct product={content.product} />}
          </section>
        </div>
        {course.free && panel}
      </div>
    </PageBody>
  );
}
