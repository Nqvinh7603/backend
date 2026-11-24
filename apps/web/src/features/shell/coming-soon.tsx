import { Construction } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { getStrings, localePath, type Locale } from "@/lib/i18n";

// Trang giữ chỗ cho mục chưa chuyển sang bản mới, để menu không dẫn vào trang trống.
export function ComingSoon({ locale, title }: { locale: Locale; title: string }) {
  const strings = getStrings(locale);
  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{title}</h1>
      <div className="mt-6 flex max-w-xl flex-col items-start gap-3 rounded-2xl bg-card p-6 shadow-card ring-1 ring-black/3 dark:ring-white/10">
        <span className="flex size-10 items-center justify-center rounded-xl bg-primary-light text-primary">
          <Construction className="size-5" />
        </span>
        <h2 className="text-base font-semibold text-foreground">{strings.web.comingSoon}</h2>
        <p className="text-sm text-muted-foreground">{strings.web.comingSoonBody}</p>
        <Button asChild variant="outline" className="mt-1 rounded-xl">
          <Link href={localePath(locale, "/roadmap/")}>{strings.nav.roadmap}</Link>
        </Button>
      </div>
    </div>
  );
}
