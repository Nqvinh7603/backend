import { ArrowRight, Code2, Layers, Timer } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { RequestFlow } from "./request-flow";
import { localePath, type Locale, type Strings } from "@/lib/i18n";

const pointIcons = [Timer, Code2, Layers];

// Đầu trang chủ: bên trái lời mời và hai nút; bên phải mô phỏng hệ thống chạy thật (thứ đáng nhớ nhất của site).
export function Hero({ locale, strings }: { locale: Locale; strings: Strings }) {
  const { hero } = strings.web;
  return (
    <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
      <div>
        <h1 className="text-[34px] leading-[40px] font-black tracking-[-0.03em] text-balance text-foreground sm:text-[42px] sm:leading-[48px] xl:text-[50px] xl:leading-[56px]">{hero.title}</h1>
        <p className="mt-5 max-w-xl text-base leading-[26px] text-muted-foreground">{hero.body}</p>
        <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
          {hero.points.map((point, index) => {
            const Icon = pointIcons[index];
            return (
              <li key={point} className="flex items-center gap-2.5 text-[13px] font-semibold text-foreground">
                <span className="flex size-9 items-center justify-center rounded-xl bg-primary-light text-primary">
                  <Icon className="size-[18px]" />
                </span>
                {point}
              </li>
            );
          })}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-12 rounded-xl px-6 text-sm font-semibold">
            <Link href={localePath(locale, "/roadmap/")}>
              {hero.start}
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 rounded-xl bg-card px-6 text-sm font-semibold">
            <Link href={localePath(locale, "/review/")}>{hero.review}</Link>
          </Button>
        </div>
      </div>
      <div className="rounded-3xl bg-card p-4 shadow-card ring-1 ring-black/3 sm:p-5 dark:ring-white/10">
        <RequestFlow locale={locale} caption={hero.simulation} />
      </div>
    </section>
  );
}
