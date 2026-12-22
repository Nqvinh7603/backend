import { ArrowRight, FileCode2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import { GroupLogoTile } from "@/features/interview/topic-icon";
import { localePath, type Locale } from "@/lib/i18n";
import { GradeDiff } from "@/features/ai-interview/grade-diff";
import { aiInterviewStrings } from "@/features/ai-interview/strings";
import { todayStrings } from "./strings";
import { TRY_PATH, tryStrings } from "@/features/projects/try-strings";

// Các khối của trang Hôm nay theo phương án A "bớt chữ, thêm hình" (06/12/2026; hero đổi sang phiếu chấm 13/12/2026), hàng bảy ô chủ đề
// có logo, "Ba cách học" bằng ảnh bìa họ công nghệ. Vẽ trên server (trang được cache ở edge cho khách).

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

// Dòng yên dưới hero: ba việc khác của SteelReed, mỗi việc một link chữ; việc cần tài khoản thì ghi rõ cho khách. Giá sổ tay lấy từ danh mục (null thì bỏ giá).
export function HomeStrip({ locale, notebookFrom }: { locale: Locale; notebookFrom: string | null }) {
  const { strip, needsAccount } = todayStrings(locale);
  const items = [
    { href: "/interview/duel/", parts: strip.duel, isGated: true },
    { href: "/notebooks/", parts: strip.notebook(notebookFrom), isGated: false },
    { href: "/me/plan/", parts: strip.plan, isGated: true },
  ];
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-2 border-t border-border px-5 py-4 text-desc text-muted-foreground sm:px-8 xl:px-10">
      {items.map((item) => (
        <li key={item.href}>
          <Link href={localePath(locale, item.href)} className="group hover:text-foreground">
            <span className="font-medium text-foreground group-hover:underline group-hover:underline-offset-4">{item.parts[0]}</span> {item.parts[1]}
            {item.isGated && <span className="guest-only"> ({needsAccount})</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export type HomeGroup = { id: string; title: string; questionCount: number; href: string };

export function TopicTiles({ locale, groups }: { locale: Locale; groups: HomeGroup[] }) {
  const text = todayStrings(locale);
  return (
    <section className="mt-10" aria-labelledby="home-topics">
      <SectionHead id="home-topics" title={text.topicsTitle} link={{ href: localePath(locale, "/interview/"), label: text.topicsAll(groups.length) }} />
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {groups.map((group) => (
          <li key={group.id} className="min-w-0">
            <Link href={group.href} className="group flex h-full flex-col items-start gap-3 border border-border bg-card p-4 transition-colors hover:border-border-strong">
              <GroupLogoTile group={group.id} />
              <span className="text-ui font-semibold text-pretty text-foreground group-hover:text-primary">{group.title}</span>
              <span className="mt-auto text-meta text-muted-foreground tabular-nums">{text.questionCount(group.questionCount)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {/* Làm được ngay không cần tài khoản (/projects/try/): một hàng riêng có nút, trước đây chỉ là một dòng chữ nhỏ. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3 border border-border bg-card p-4">
        <FileCode2 className="size-5 shrink-0 text-primary max-sm:hidden" strokeWidth={1.75} aria-hidden="true" />
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-ui font-semibold text-foreground">{tryStrings(locale).homeTitle}</h3>
          <p className="mt-0.5 text-desc text-pretty text-muted-foreground">{tryStrings(locale).homeLine}</p>
        </div>
        <Button asChild variant="outline">
          <Link href={localePath(locale, TRY_PATH)}>{tryStrings(locale).homeLink}</Link>
        </Button>
      </div>
    </section>
  );
}

// Ảnh bìa họ công nghệ có sẵn (public/covers/families, bản sáng và tối). Điện thoại: hàng ngang ảnh nhỏ bên trái,
// không xếp ba ảnh cao chồng nhau; từ md: ba card dọc ảnh trên.
const WAYS = [
  { image: "java", path: "/interview/" },
  { image: "kafka", path: "/architecture/" },
  { image: "docker", path: "/project/" },
];

export function LearningWays({ locale, questionTotal }: { locale: Locale; questionTotal: number }) {
  const text = todayStrings(locale);
  return (
    <section className="mt-10" aria-labelledby="home-ways">
      <SectionHead id="home-ways" title={text.waysTitle} />
      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-5">
        {text.ways(questionTotal).map((way, index) => (
          <li key={way.title} className="min-w-0">
            <Link href={localePath(locale, WAYS[index].path)} className="group grid h-full grid-cols-[7.5rem_minmax(0,1fr)] border border-border bg-card transition-colors hover:border-border-strong md:flex md:flex-col">
              <span className="relative overflow-hidden border-r border-border md:aspect-[2/1] md:border-r-0 md:border-b" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh nhỏ (~10 KB), không cần bộ tối ưu ảnh */}
                <img src={`/covers/families/${WAYS[index].image}.webp`} alt="" width={1200} height={600} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-left dark:hidden" />
                {/* eslint-disable-next-line @next/next/no-img-element -- như trên, bản nền tối */}
                <img src={`/covers/families/${WAYS[index].image}-dark.webp`} alt="" width={1200} height={600} loading="lazy" decoding="async" className="absolute inset-0 hidden size-full object-cover object-left dark:block" />
              </span>
              <span className="min-w-0 p-4">
                <span className="block text-meta text-muted-foreground">{way.kicker}</span>
                <span className="mt-1 block text-item text-foreground group-hover:text-primary">{way.title}</span>
                <span className="mt-1 block text-desc text-muted-foreground">{way.body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
