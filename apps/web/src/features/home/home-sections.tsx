import { ArrowRight, FileCode2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import { localePath, type Locale } from "@/lib/i18n";
import { GradeDiff } from "@/features/ai-interview/grade-diff";
import { aiInterviewStrings } from "@/features/ai-interview/strings";
import { SystemLocator } from "@/features/system-map/locator";
import { partsOfTopics } from "@/features/system-map/topology";
import { tryGradingHref } from "./hero";
import { todayStrings } from "./strings";
import { TRY_PATH, tryStrings } from "@/features/projects/try-strings";

// Các khối của trang chủ khách, dưới hero bản đồ hệ thống (break-it.tsx, 22/12/2026): mục lục chủ đề, AI chấm, các lối luyện khác.
// Vẽ trên server (trang được cache ở edge cho khách).

export function SectionHead({ id, title, link }: { id: string; title: string; link?: { href: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 id={id} className="text-subhead text-balance text-foreground">
        {title}
      </h2>
      {link && (
        <Link href={link.href} className="group inline-flex min-h-6 shrink-0 items-center gap-1.5 text-ui font-semibold text-primary">
          {link.label}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}

// Phiếu chấm mẫu ở hero (bản A "phiếu chấm như review code", 13/12/2026): một lượt chấm thật của Phỏng vấn với AI chấm,
// vẽ bằng đúng GradeDiff của màn kết quả. Toàn HTML/CSS tĩnh (không ảnh, không gọi API) nên không làm chậm LCP; chỉ hiện dần
// một lần bằng opacity (.sheet-in), tắt khi giảm chuyển động.
export function GradeSheet({ locale }: { locale: Locale }) {
  const text = todayStrings(locale).sheet;
  const labels = aiInterviewStrings(locale);
  return (
    <figure aria-label={text.label} className="sheet-in m-0 min-w-0 border border-border bg-background">
      <figcaption className="flex h-10 items-center justify-between gap-3 border-b border-border px-4 font-mono text-meta whitespace-nowrap text-muted-foreground">
        <span className="truncate">{text.where}</span>
        <span>{text.quota(AI_ANSWERS_PER_DAY.free)}</span>
      </figcaption>
      <div className="grid gap-4 p-4 sm:p-5">
        <p className="text-item text-pretty text-foreground">{text.question}</p>
        <p className="border-l-2 border-border-strong pl-3 text-desc text-pretty text-muted-foreground">{text.answer}</p>
        <p className="flex items-baseline gap-2">
          <span className="text-stat font-semibold text-foreground tabular-nums">{text.score}</span>
          <span className="text-desc text-muted-foreground">{text.verdict}</span>
        </p>
        <GradeDiff covered={text.covered} missing={text.missing} labels={{ covered: labels.covered, missing: labels.missing }} />
        <p className="text-desc text-pretty text-foreground">
          <span className="mb-1 block font-mono text-meta text-muted-foreground">{text.followLabel}</span>
          {text.follow}
        </p>
      </div>
    </figure>
  );
}

// "Gõ câu trả lời, xem mình thiếu ý nào": lời mời bên trái, một phiếu chấm thật bên phải.
export function GradePitch({ locale }: { locale: Locale }) {
  const text = todayStrings(locale);
  return (
    <section className="mt-16 grid grid-cols-1 items-center gap-x-12 gap-y-6 min-[75rem]:grid-cols-[minmax(0,1fr)_32rem]" aria-labelledby="home-grade">
      <div className="min-w-0">
        <h2 id="home-grade" className="max-w-xl text-title-sm font-semibold text-balance text-foreground sm:text-title">
          {text.gradeTitle}
        </h2>
        <p className="mt-4 max-w-xl text-lead text-pretty text-muted-foreground">{text.gradeLead}</p>
        <Button asChild variant="outline" className="mt-5">
          <Link href={tryGradingHref(locale, false)} prefetch={false}>
            {text.tryGradingGuest}
          </Link>
        </Button>
      </div>
      <GradeSheet locale={locale} />
    </section>
  );
}

// Các lối luyện còn lại, mỗi lối một ô kẻ tóc; việc cần tài khoản thì ghi rõ. Giá sổ tay lấy từ danh mục (null thì bỏ giá).
export function MoreWays({ locale, notebookFrom }: { locale: Locale; notebookFrom: string | null }) {
  const { strip, ways, waysTitle, needsAccount } = todayStrings(locale);
  const items = [
    { href: "/architecture/", parts: ways[0], isGated: false },
    { href: "/project/", parts: ways[1], isGated: false },
    { href: "/notebooks/", parts: strip.notebook(notebookFrom), isGated: false },
    { href: "/interview/duel/", parts: strip.duel, isGated: true },
    { href: "/me/plan/", parts: strip.plan, isGated: true },
  ];
  return (
    <section className="mt-16" aria-labelledby="home-ways">
      <SectionHead id="home-ways" title={waysTitle} />
      {/* Làm được ngay không cần tài khoản (/projects/try/): đứng đầu và có nút. */}
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 border border-border bg-card p-5">
        <FileCode2 className="size-5 shrink-0 text-primary max-sm:hidden" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-item text-foreground">{tryStrings(locale).homeTitle}</h3>
          <p className="mt-0.5 text-desc text-pretty text-muted-foreground">{tryStrings(locale).homeLine}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={localePath(locale, TRY_PATH)}>{tryStrings(locale).homeLink}</Link>
        </Button>
      </div>
      <ul className="grid grid-cols-1 border-x border-b border-border bg-card max-lg:divide-y max-lg:divide-border lg:grid-cols-5 lg:divide-x lg:divide-border">
        {items.map((item) => (
          <li key={item.href} className="min-w-0">
            <Link href={localePath(locale, item.href)} className="group flex h-full min-h-14 flex-col justify-center px-5 py-3 transition-colors hover:bg-item-hover lg:justify-start lg:py-4">
              <span className="text-ui font-semibold text-foreground group-hover:text-primary">{item.parts[0]}</span>
              <span className="mt-0.5 text-desc text-pretty text-muted-foreground">
                {item.parts[1]}
                {item.isGated && ` (${needsAccount})`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type HomeGroup = { id: string; title: string; questionCount: number; href: string; topics: readonly { id: string; title: string }[] };

// Mục lục chủ đề: một bảng kẻ tóc liền nhau, mỗi ô là một vùng của hệ thống (ký hiệu tô đúng khối), tên, các chủ đề con và số câu.
export function TopicIndex({ locale, groups }: { locale: Locale; groups: HomeGroup[] }) {
  const text = todayStrings(locale);
  return (
    <section className="mt-16" aria-labelledby="home-topics">
      <SectionHead id="home-topics" title={text.topicsTitle} link={{ href: localePath(locale, "/interview/"), label: text.topicsAll(groups.length) }} />
      <ul className="mt-4 grid grid-cols-1 border-t border-l border-border bg-card sm:grid-cols-2 min-[75rem]:grid-cols-4">
        {groups.map((group) => (
          <li key={group.id} className="min-w-0 border-r border-b border-border">
            <Link href={group.href} className="group grid h-full grid-cols-[minmax(0,1fr)_auto] content-start gap-x-4 p-4 sm:p-5 transition-colors hover:bg-item-hover">
              <span className="text-item text-foreground group-hover:text-primary">{group.title}</span>
              <SystemLocator parts={partsOfTopics(group.topics.map((topic) => topic.id))} />
              <span className="mt-1 text-meta text-muted-foreground tabular-nums">{text.questionCount(group.questionCount)}</span>
              {group.topics.length > 1 && <span className="col-span-2 mt-2 text-desc text-pretty text-muted-foreground max-sm:hidden">{group.topics.map((topic) => topic.title).join(", ")}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
