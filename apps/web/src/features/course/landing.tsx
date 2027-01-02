import Link from "next/link";
import { BandTitle, HubBand } from "@/components/hub-band";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { BuyPanel } from "./buy-panel";
import { courseContent, headingTitle } from "./catalog";
import { CourseFacts } from "./course-facts";
import { CourseMat } from "./course-picture";
import { Curriculum } from "./curriculum-view";
import { DiffDemo, EnterpriseDemo, KafkaDemo, ReviewDemo, SecurityDemo, SpringAiDemo, SqlDemo } from "./diff-demo";
import { coursePath, type CourseSlug, SETUP_PATH } from "./gate";
import { JoinButton } from "./join-button";
import { JoinPanel } from "./join-panel";
import { CourseProduct } from "./product";
import { courseStrings } from "./strings";
import { continueChapter, doneCount, hasJoined, type CourseOutline } from "./types";
import { WalletDemo } from "./wallet-demo-view";

// Hình bấm được ở dải đầu, mỗi khoá một hình.
const DEMOS: Record<CourseSlug, typeof WalletDemo> = { ewallet: WalletDemo, enterprise: EnterpriseDemo, sql: SqlDemo, security: SecurityDemo, "kafka-redis": KafkaDemo, "spring-ai": SpringAiDemo, git: DiffDemo, review: ReviewDemo };

// Trang giới thiệu khoá học: học xong làm được gì, các chương, cách học, cần gì trước, giá. Màn rộng thì khung giá dính bên phải.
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
  // Giá chỉ ghi khi chưa có quyền đọc cả khoá.
  const price = course.free ? (isJoined ? null : t.index.free) : access.full ? null : priceVnd === null ? t.notOnSale : `${formatVnd(priceVnd)} ${t.stats.price}`;
  // Đã mua hoặc đã tham gia: không còn gì để bấm trong khung bên phải, nên bỏ khung, ghi một dòng ở dải đầu và nội dung dùng cả bề ngang.
  const status = access.owned ? t.buy.owned : course.free && isJoined ? t.join.open : null;
  // Mỗi trang một nút tô đậm: nút ở dải đầu. Đã học xong chương miễn phí mà chưa mua thì nút mua là nút chính.
  const isBuyMain = !course.free && !access.full && done > 0 && priceVnd !== null && Boolean(course.plan);
  const panel = !status && (
    <aside aria-label={course.free ? t.join.title : t.buy.title} className="min-w-0 lg:order-last">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card lg:sticky lg:top-20">
        {!course.free && <h2 className="mb-3 text-item text-foreground">{t.buy.title}</h2>}
        {course.free ? (
          <JoinPanel locale={locale} slug={slug} path={coursePath(slug, start?.number ?? 1)} variant="outline" />
        ) : (
          <BuyPanel locale={locale} course={course} includes={content.includes} variant={isBuyMain ? "default" : "outline"} />
        )}
      </div>
    </aside>
  );
  return (
    <PageBody>
      <HubBand
        labelledBy="course-title"
        className="overflow-visible [&>div]:items-center [&>div]:p-0"
        panel={
          <CourseMat slug={slug} locale={locale} className="rounded-3xl p-3 @min-[40rem]:p-6">
            <Demo locale={locale} />
          </CourseMat>
        }
      >
        <BandTitle id="course-title" title={headingTitle(content.title)} lead={content.lead} />
        {t.vietnameseOnly && <p className="mt-3 text-ui font-medium text-foreground">{t.vietnameseOnly}</p>}
        <CourseFacts locale={locale} course={course} price={price} status={status} className="mt-5" />
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {start && canJoin && <JoinButton slug={slug} path={coursePath(slug, start.number)} locale={locale} className="max-sm:w-full" />}
          {start && !canJoin && (
            <Button asChild size="lg" variant={isBuyMain ? "outline" : "default"} className="max-sm:w-full">
              <Link href={localePath(locale, coursePath(course.slug, start.number))} prefetch={false}>
                {isLearning ? t.continueAt(start.number) : t.readFree}
              </Link>
            </Button>
          )}
          <Button asChild size="lg" variant="ghost" className="text-foreground max-sm:w-full">
            <a href="#chapters">{t.seeChapters}</a>
          </Button>
        </div>
      </HubBand>

      <div className={cn("mt-12 grid gap-12 lg:mt-16", panel && "lg:grid-cols-[minmax(0,1fr)_20rem]")}>
        {/* Màn hẹp: giá và nút mua đứng ngay sau dải đầu. Khoá miễn phí đã có nút tham gia ở dải đầu nên khung nằm cuối. */}
        {!course.free && panel}
        <div className="@container grid min-w-0 gap-14">
          <section aria-labelledby="outcome">
            <SectionTitle id="outcome">{t.outcomeTitle}</SectionTitle>
            <Rows items={content.outcome} />
            {content.product?.place === "outcome" && <CourseProduct product={content.product} />}
          </section>
          <Curriculum locale={locale} course={course} parts={content.parts} openChapter={start?.number} />
          <section aria-labelledby="how">
            <SectionTitle id="how">{t.howTitle}</SectionTitle>
            <ol className="course-steps mt-6">
              {content.steps.map((step, index) => (
                <li key={step.title}>
                  <span className="course-step-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-item text-balance text-foreground">{step.title}</h3>
                    <p className="mt-1 text-desc text-pretty text-muted-foreground">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
            {content.product?.place === "how" && <CourseProduct product={content.product} />}
          </section>
          <section aria-labelledby="needs">
            <SectionTitle id="needs">{t.needsTitle}</SectionTitle>
            <Rows items={content.needs} />
            <Link href={localePath(locale, SETUP_PATH)} prefetch={false} className="mt-4 inline-block text-ui font-semibold text-primary underline-offset-4 hover:underline">
              {t.setupLink}
            </Link>
          </section>
        </div>
        {course.free && panel}
      </div>
    </PageBody>
  );
}

function SectionTitle({ id, children }: { id: string; children: string }) {
  return (
    <h2 id={id} className="scroll-mt-20 text-heading text-balance text-foreground">
      {children}
    </h2>
  );
}

// Bảng hai cột: tên mục bên trái, một hai câu bên phải. Đọc lướt cột trái là đủ ý.
function Rows({ items }: { items: { title: string; body: string }[] }) {
  return (
    <ul className="mt-4 divide-y divide-border border-y border-border">
      {items.map((item) => (
        <li key={item.title} className="grid gap-x-8 gap-y-1 py-4 @min-[34rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <h3 className="text-item text-pretty text-foreground">{item.title}</h3>
          <p className="text-desc text-pretty text-muted-foreground">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}
