import { Map as MapIcon } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PATH_HOME } from "@/features/learn/types";
import { localePath, type Locale } from "@/lib/i18n";
import { levelTestStrings } from "./strings";

// Điểm thấp: nói thẳng là đang thiếu nền và chỉ đúng một chỗ để bắt đầu.
export function BasicsCta({ locale }: { locale: Locale }) {
  const t = levelTestStrings(locale).basics;
  return (
    <section aria-labelledby="lt-basics" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="min-w-0 flex-1 basis-64">
        <h2 id="lt-basics" className="text-item text-foreground">
          {t.title}
        </h2>
        <p className="mt-1 text-desc text-pretty text-muted-foreground">{t.body}</p>
      </div>
      <Button asChild>
        <Link href={localePath(locale, PATH_HOME)}>
          <MapIcon />
          {t.action}
        </Link>
      </Button>
    </section>
  );
}
