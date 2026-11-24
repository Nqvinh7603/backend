import { ArrowRight } from "lucide-react";
import { MemberLink as Link } from "@/features/access/member-link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale, type Strings } from "@/lib/i18n";
import { RequestFlow } from "./request-flow";

// Đầu trang chủ: lời mời gọn bên trái, bên phải là hệ thống ví điện tử chạy thật (thứ đáng nhớ nhất của site).
export function Hero({ locale, strings }: { locale: Locale; strings: Strings }) {
  const { hero } = strings.web;
  return (
    <section className="grid gap-8 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-end xl:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] xl:gap-12">
      <div className="lg:pb-2">
        <h1 className="text-[36px] leading-[42px] font-extrabold tracking-[-0.035em] text-balance text-foreground sm:text-[46px] sm:leading-[52px]">{hero.title}</h1>
        <p className="mt-5 text-[16px] leading-7 text-muted-foreground">{hero.body}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href={localePath(locale, "/roadmap/")}>
              {hero.start}
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={localePath(locale, "/review/")}>{hero.review}</Link>
          </Button>
        </div>
      </div>
      <RequestFlow locale={locale} caption={hero.simulation} />
    </section>
  );
}
