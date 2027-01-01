import Link from "next/link";
import { PageBody, PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { BuyCourseButton } from "./buy-button";
import { courseContent, headingTitle } from "./catalog";
import { CourseFacts } from "./course-facts";
import { CourseLogos, CoursePicture } from "./course-picture";
import { coursePath, isCourseSlug, SETUP_PATH } from "./gate";
import { CHECK_COMMANDS } from "./setup";
import { courseStrings } from "./strings";
import type { CourseOutline } from "./types";

// Trang danh sách khoá học: ba thẻ một hàng khi đủ rộng, hai thẻ ở máy tính bảng, một thẻ ở điện thoại. Khoá chưa có chương nào thì không hiện.
export function CoursesIndex({ locale, courses }: { locale: Locale; courses: CourseOutline[] }) {
  const t = courseStrings(locale);
  // Khoá trả phí đứng trước, trong mỗi nhóm giữ thứ tự của COURSE_SLUGS.
  const ordered = [...courses].sort((a, b) => Number(!!a.free) - Number(!!b.free));
  return (
    <PageBody className="@container min-h-dvh">
      <PageHeader isHub title={t.index.title} lead={t.index.lead} />
      <ul className="mt-8 grid gap-5 @min-[40rem]:grid-cols-2 @min-[54rem]:grid-cols-3">
        {ordered.map((course) => (
          <CourseCard key={course.slug} locale={locale} course={course} />
        ))}
        <SetupTile locale={locale} />
      </ul>
    </PageBody>
  );
}

// Ô cài đặt lấp phần trống của hàng cuối (course.css, .course-setup): mấy khoá thì lưới cũng kín. Hàng cuối đã đủ thẻ thì ô thành một dải ngang.
function SetupTile({ locale }: { locale: Locale }) {
  const t = courseStrings(locale).index;
  return (
    <li className="course-setup min-w-0">
      <section aria-labelledby="setup" className="@container h-full rounded-3xl bg-muted p-5 @min-[40rem]:p-6">
        <div className="flex h-full flex-col gap-6 @min-[60rem]:grid @min-[60rem]:grid-cols-2 @min-[60rem]:gap-x-10">
          <div className="min-w-0">
            <h2 id="setup" className="text-subhead text-balance text-foreground">
              {t.setup}
            </h2>
            <p className="mt-1.5 text-ui text-pretty text-muted-foreground">{t.setupBody}</p>
          </div>
          <ul className="grid gap-x-8 gap-y-4 @min-[32rem]:grid-cols-2">
            {t.setupTools.map((tool) => (
              <li key={tool.logo} className="flex items-center gap-3">
                <span className="course-logo shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element -- logo SVG tĩnh, không cần next/image */}
                  <img src={`/icons/logos/${tool.logo}.svg`} alt="" width={22} height={22} />
                </span>
                <span className="min-w-0 text-ui">
                  <span className="block font-semibold text-foreground">{tool.name}</span>
                  <span className="block text-muted-foreground">{tool.use}</span>
                </span>
              </li>
            ))}
          </ul>
          {/* Ô đủ rộng mới có phần này: bốn lệnh thật ở cuối hướng dẫn. */}
          <div className="hidden min-w-0 overflow-clip rounded-xl border border-border bg-card @min-[32rem]:block @min-[60rem]:col-start-2 @min-[60rem]:row-span-3 @min-[60rem]:row-start-1 @min-[60rem]:self-center">
            <p className="border-b border-border px-4 py-2.5 text-meta font-medium text-foreground">{t.setupCheck}</p>
            <pre className="overflow-x-auto px-4 py-3 font-mono text-desc leading-7 text-foreground">{CHECK_COMMANDS}</pre>
          </div>
          <Button asChild size="lg" variant="outline" className="mt-auto self-start @max-[24rem]:w-full">
            <Link href={localePath(locale, SETUP_PATH)} prefetch={false}>
              {t.setupOpen}
            </Link>
          </Button>
        </div>
      </section>
    </li>
  );
}

// Thẻ dọc: hình và logo của khoá ở trên, chữ và giá ở dưới. Bấm vào đâu cũng mở trang khoá (link ở tên phủ cả thẻ), trừ nút giỏ hàng.
function CourseCard({ locale, course }: { locale: Locale; course: CourseOutline }) {
  const t = courseStrings(locale);
  if (!isCourseSlug(course.slug)) return null;
  const content = courseContent(course.slug, locale);
  const { access, plan, priceVnd, listPriceVnd } = course;
  const isSold = !course.free && !access.owned;
  const price = course.free ? t.index.free : access.owned ? t.index.owned : priceVnd === null ? t.notOnSale : formatVnd(priceVnd);
  const hasEarlyPrice = isSold && priceVnd !== null && priceVnd < listPriceVnd;
  // Đang đọc bằng Pro Max thì không mời mua ở đây; trang khoá có nút mua để giữ mãi. Quản trị thấy thẻ như khách.
  const cartPlan = isSold && priceVnd !== null && (!access.full || access.staff) ? plan : null;
  return (
    <li className="min-w-0">
      <article aria-labelledby={`course-${course.slug}`} className="relative flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-card transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-card-hover">
        <CoursePicture slug={course.slug} locale={locale} className="course-cover">
          <CourseLogos logos={content.parts.flatMap((part) => part.logos)} />
        </CoursePicture>
        <div className="flex flex-1 flex-col p-5">
          <h2 id={`course-${course.slug}`} className="text-subhead text-balance text-foreground">
            <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} className="outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50">
              {headingTitle(content.title)}
            </Link>
          </h2>
          <p className="mt-1.5 text-ui text-pretty text-muted-foreground">{content.pitch}</p>
          <div className="mt-auto pt-5">
            <CourseFacts locale={locale} course={course} className="border-t border-border pt-4" />
            <p className="mt-3 text-subhead text-foreground tabular-nums">
              {price}
              {hasEarlyPrice && <s className="ml-2 text-ui font-normal text-muted-foreground">{formatVnd(listPriceVnd)}</s>}
            </p>
            <div className="mt-4 flex gap-2">
              {cartPlan && <BuyCourseButton plan={cartPlan} locale={locale} label={t.index.addToCart} className="relative z-10 min-w-0 flex-1 px-3" />}
              <Button asChild size="lg" variant="outline" className={cartPlan ? "relative z-10 px-3.5" : "relative z-10 flex-1"}>
                <Link href={localePath(locale, coursePath(course.slug))} prefetch={false} aria-label={`${cartPlan ? t.index.details : t.index.open}: ${content.title}`}>
                  {cartPlan ? t.index.details : t.index.open}
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </article>
    </li>
  );
}
