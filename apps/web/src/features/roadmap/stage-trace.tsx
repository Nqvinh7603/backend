import Link from "next/link";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { localePath, type Locale, type Strings } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { postCount, stages } from "./stages";

// Lộ trình vẽ như một trace: mỗi chặng là một span, bắt đầu nơi chặng trước kết thúc, dài theo số bài.
// Nhìn một khối là thấy thứ tự học và khối lượng từng chặng. Bấm một dòng để tới chặng đó trên trang Lộ trình.
// `isAnimated`: các span vẽ lần lượt từ trái sang khi tải trang (một khoảnh khắc chuyển động duy nhất của trang Lộ trình).
export function StageTrace({ locale, strings, hrefFor, isAnimated = false }: { locale: Locale; strings: Strings; hrefFor?: (id: string) => string; isAnimated?: boolean }) {
  const counts = stages.map(postCount);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const starts = counts.map((_, index) => counts.slice(0, index).reduce((sum, count) => sum + count, 0));
  return (
    <ol className="border-y border-border">
      {stages.map((stage, index) => {
        const start = (starts[index] / total) * 100;
        const width = (counts[index] / total) * 100;
        return (
          <li key={stage.id} className="border-b border-border last:border-b-0">
            <Link
              href={hrefFor ? hrefFor(stage.id) : localePath(locale, `/roadmap/#${stage.id}`)}
              className="group grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 py-3.5 transition-colors hover:bg-item-hover sm:px-3 md:grid-cols-[2rem_minmax(0,15rem)_minmax(0,1fr)_4.5rem] md:gap-x-5"
            >
              <span className="text-[15px] font-semibold text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-foreground group-hover:text-primary">{stage.title[locale].replace(/^\d+\.\s*/, "")}</span>
                <LevelMeter level={stage.level} label={strings.levels[stage.level]} className="mt-0.5" />
              </span>
              <span className="text-right text-[14px] text-muted-foreground tabular-nums md:order-last">{strings.web.posts(counts[index])}</span>
              <span className="relative col-span-3 col-start-1 h-2 bg-muted md:col-span-1 md:col-start-auto" aria-hidden="true">
                <span
                  className={cn("absolute inset-y-0 bg-primary/85 group-hover:bg-primary", isAnimated && "trace-span")}
                  style={{ left: `${start}%`, width: `${Math.max(width, 0.8)}%`, animationDelay: isAnimated ? `${index * 90}ms` : undefined }}
                />
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
