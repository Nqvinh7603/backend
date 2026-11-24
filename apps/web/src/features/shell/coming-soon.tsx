import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getStrings, localePath, type Locale } from "@/lib/i18n";

// Trang giữ chỗ cho mục chưa chuyển sang bản mới, để menu không dẫn vào trang trống.
export function ComingSoon({ locale, title }: { locale: Locale; title: string }) {
  const strings = getStrings(locale);
  return (
    <div className="px-4 py-8 sm:px-8 lg:py-12">
      <div className="mx-auto max-w-[44rem]">
        <h1 className="text-[28px] leading-9 font-bold tracking-[-0.02em] text-foreground sm:text-[32px] sm:leading-10">{title}</h1>
        <div className="mt-8 border-t border-border pt-6">
          <h2 className="text-[17px] font-semibold text-foreground">{strings.web.comingSoon}</h2>
          <p className="mt-2 text-[16px] leading-7 text-muted-foreground">{strings.web.comingSoonBody}</p>
          <Button asChild variant="outline" className="mt-5">
            <Link href={localePath(locale, "/roadmap/")}>
              {strings.nav.roadmap}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
