import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { TechCover } from "@/features/posts/components/tech-cover";
import { stageCoverLogos } from "@/features/posts/tech-logos";
import { postCount, stageTone, stages } from "@/features/roadmap/stages";
import { localePath, type Locale, type Strings } from "@/lib/i18n";

// Tám chặng lộ trình dạng card có ảnh bìa: người học chọn chặng theo trình độ và số bài.
export function StageGrid({ locale, strings }: { locale: Locale; strings: Strings }) {
  return (
    <div className="scrollbar-clean -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 *:w-[80%] *:shrink-0 *:snap-start sm:mx-0 sm:grid sm:snap-none sm:overflow-visible sm:px-0 sm:pb-0 sm:*:w-auto sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
      {stages.map((stage) => {
        const tone = stageTone[stage.id];
        return (
          <Link key={stage.id} href={localePath(locale, `/roadmap/#${stage.id}`)} className="group flex flex-col overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-black/3 transition-shadow hover:shadow-card-hover dark:ring-white/10">
            <div className="relative">
              <TechCover logos={stageCoverLogos(stage.id)} label={tone.badge} tone={tone.tone} stageId={stage.id} className="aspect-[16/9]" />
            </div>
            <div className="flex flex-1 flex-col p-4 sm:p-5">
              <h3 className="text-base leading-6 font-bold text-foreground group-hover:text-primary">{stage.title[locale]}</h3>
              <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{stage.goal[locale]}</p>
              <p className="mt-auto flex items-center justify-between pt-4 text-sm">
                <span className="flex items-center gap-4 text-muted-foreground">
                  {strings.web.posts(postCount(stage))}
                  <LevelMeter level={stage.level} label={strings.levels[stage.level]} />
                </span>
                <ArrowRight className="size-4 text-primary transition-transform group-hover:translate-x-0.5" />
              </p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
