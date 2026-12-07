import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { GroupLogoTile } from "@/features/interview/topic-icon";
import { localePath, type Locale } from "@/lib/i18n";
import { todayStrings } from "./strings";
import { TRY_PATH, tryStrings } from "@/features/projects/try-strings";

// Các khối của trang Hôm nay theo phương án A "bớt chữ, thêm hình" (06/12/2026): thẻ chốt mẫu ở hero, hàng bảy ô chủ đề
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

// Thẻ chốt mẫu (câu HashMap): đúng hình một thẻ ở Ôn lại, bấm cả thẻ là mở câu. Hai nút "Chưa / Nhớ rồi" chỉ là hình.
export function SampleKeyCard({ locale, href }: { locale: Locale; href: string }) {
  const text = todayStrings(locale).sample;
  return (
    <Link href={href} aria-label={`${text.label}: ${text.question}`} className="group block min-w-0 border border-border bg-background p-5 transition-colors hover:border-border-strong">
      <span className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 text-tag text-foreground">
          <GroupLogoTile group="java" flat logoSize={16} className="size-7" />
          {text.topic}
        </span>
        <span className="text-meta text-muted-foreground">{text.kind}</span>
      </span>
      <span className="mt-4 block text-item text-foreground group-hover:text-primary">{text.question}</span>
      <ul className="mt-3 space-y-2 text-desc text-pretty text-muted-foreground">
        {text.points.map((point) => (
          <li key={point} className="flex gap-2">
            <span className="mt-2 size-1.5 shrink-0 bg-primary" aria-hidden="true" />
            {point}
          </li>
        ))}
      </ul>
      <span className="mt-5 flex items-center justify-between gap-3 border-t border-border pt-3 text-ui" aria-hidden="true">
        <span className="text-muted-foreground">{text.ask}</span>
        <span className="flex gap-2">
          <span className="inline-flex h-8 items-center border border-border-strong bg-card px-3 font-semibold text-foreground">{text.again}</span>
          <span className="inline-flex h-8 items-center bg-primary px-3 font-semibold text-primary-foreground">{text.got}</span>
        </span>
      </span>
    </Link>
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
      <p className="mt-3 text-desc text-muted-foreground">
        {tryStrings(locale).homeLine}{" "}
        <Link href={localePath(locale, TRY_PATH)} className="font-semibold text-primary hover:underline">
          {tryStrings(locale).homeLink}
        </Link>
      </p>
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
