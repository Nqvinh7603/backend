import { libraryStrings } from "./strings";
import type { Locale } from "@/lib/i18n";

type Props = { locale: Locale; title: string; covers: string[]; posts: number; topics: number; hours: number };

// Đầu trang Bài viết: tên, một câu, ba con số; bên phải (từ lg) là chồng ba ảnh bìa mới nhất xếp lệch bậc thang.
// Khung kẻ tóc trên nền lưới chấm, góc vuông; ảnh là bìa thật của site nên không cần hình minh hoạ riêng.
export function LibraryHero({ locale, title, covers, posts, topics, hours }: Props) {
  const text = libraryStrings(locale);
  const stats = [
    { value: posts, label: text.stats.posts },
    { value: topics, label: text.stats.topics },
    { value: hours, label: text.stats.hours },
  ];
  return (
    <header className="relative overflow-hidden border border-border bg-card">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--border-strong)_1px,transparent_1px)] [background-size:16px_16px] opacity-60 [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden="true" />
      <div className="relative grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_26rem] xl:p-10">
        <div className="min-w-0">
          <h1 className="text-[28px] leading-9 font-bold tracking-[-0.02em] text-foreground sm:text-[36px] sm:leading-[44px]">{title}</h1>
          <p className="mt-3 max-w-[38rem] text-[16px] leading-[26px] text-muted-foreground">{text.lead}</p>
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4">
            {stats.map((stat) => (
              <div key={stat.label} className="flex flex-col-reverse">
                <dt className="text-[13px] text-muted-foreground">{stat.label}</dt>
                <dd className="text-[28px] leading-8 font-bold tracking-[-0.02em] text-foreground tabular-nums">{stat.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative hidden h-56 lg:block xl:h-60" aria-hidden="true">
          {covers.slice(0, 3).map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh
            <img
              key={src}
              src={src}
              alt=""
              width={1200}
              height={630}
              loading="eager"
              decoding="async"
              className="absolute w-[78%] border border-border shadow-[8px_8px_0_0_var(--border)] dark:brightness-[0.9]"
              style={{ left: `${(2 - index) * 11}%`, top: `${(2 - index) * 21}%`, zIndex: 3 - index }}
            />
          ))}
        </div>
      </div>
    </header>
  );
}
