import { ArrowRight, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStrings } from "./strings";
import { PATH_HOME, type StepPlace } from "./types";

// Cuối bài viết của chặng 7 tới 12: một lối đi tiếp là bài sau của chặng, giống cuối trang bài học.
export function StepNext({ locale, place, className }: { locale: Locale; place: StepPlace; className?: string }) {
  const text = learnStrings(locale).path;
  const { prev, next, nextStage } = place;
  return (
    <section className={className}>
      <div className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <p className="text-ui text-muted-foreground">{!next ? text.lastStep : nextStage ? text.nextStageStart(nextStage.number, nextStage.title) : text.nextStep}</p>
        {next && <p className="mt-1 text-subhead text-foreground wrap-anywhere">{next.title}</p>}
        {next && <p className="mt-0.5 text-desc text-muted-foreground wrap-anywhere">{next.note}</p>}
        <Button asChild size="lg" variant="cta" className="mt-4">
          {/* prefetch tắt: bài Pro tính lượt đọc thử theo từng lần mở. */}
          <Link href={next ? next.href : localePath(locale, PATH_HOME)} prefetch={false}>
            {next ? text.start : text.backToPath}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {prev && (
        <Link href={prev.href} prefetch={false} className="mt-4 inline-flex min-h-9 items-center gap-1 text-ui text-muted-foreground underline-offset-4 wrap-anywhere hover:text-foreground hover:underline">
          <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
          {learnStrings(locale).lesson.prev(prev.title)}
        </Link>
      )}
    </section>
  );
}
