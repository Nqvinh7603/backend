import { ArrowRight, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { learnStrings } from "./strings";
import { PATH_HOME, type StepPlace } from "./types";

// Bài viết thuộc chặng 7 tới 12 có đầu và cuối giống trang bài học: trên là chặng và số thứ tự, dưới là bài tiếp theo của chặng. Luôn hiện, kể cả
// khi người đọc tới từ Thư viện hay Google, để ai cũng biết bài này nằm ở đâu trong lộ trình.
export function StepBack({ locale, place }: { locale: Locale; place: StepPlace }) {
  const text = learnStrings(locale).path;
  return (
    <p className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-1 text-ui">
      <Link href={place.stage.href} className="inline-flex min-w-0 items-center gap-1 font-semibold text-primary underline-offset-4 wrap-anywhere hover:underline">
        <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
        {text.stage(place.stage.number)}: {place.stage.title}
      </Link>
      <span className="text-muted-foreground tabular-nums">{text.step(place.index + 1, place.total)}</span>
    </p>
  );
}

export function StepNext({ locale, place, className }: { locale: Locale; place: StepPlace; className?: string }) {
  const text = learnStrings(locale).path;
  const { next, nextStage } = place;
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
    </section>
  );
}
