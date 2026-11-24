import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { getPosts } from "@/features/posts/server/content";
import { StageLogos } from "@/features/roadmap/stage-logos";
import { StageNodes } from "@/features/roadmap/stage-nodes";
import { postCount, stages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.roadmap } : {};
}

// Lộ trình là một chuỗi thật (chặng sau dựa trên chặng trước), nên vẽ thành trục dọc có số thứ tự.
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const posts = await getPosts(lang);

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1100px]">
        <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{strings.web.menu.roadmap}</h1>
        <p className="mt-2 max-w-2xl text-base leading-[26px] text-muted-foreground">{strings.web.stagesBody}</p>
        <ol className="relative mt-10">
          {stages.map((stage, index) => (
            <li key={stage.id} id={stage.id} className="relative grid scroll-mt-24 grid-cols-[2.75rem_minmax(0,1fr)] gap-x-5 pb-12 last:pb-0 sm:grid-cols-[3.5rem_minmax(0,1fr)]">
              {index < stages.length - 1 && <span className="absolute top-14 bottom-2 left-[1.375rem] w-px bg-border-strong sm:left-7" aria-hidden="true" />}
              <span className="relative z-10 flex size-11 items-center justify-center rounded-full bg-card text-base font-bold text-primary shadow-card ring-1 ring-border-strong sm:size-14 sm:text-lg">{index + 1}</span>
              <div className="min-w-0 pt-1 sm:pt-2.5">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                  <h2 className="text-xl font-bold text-foreground">{stage.title[lang].replace(/^\d+\.\s*/, "")}</h2>
                  <LevelMeter level={stage.level} label={strings.levels[stage.level]} />
                  <span className="text-sm text-muted-foreground">{strings.web.posts(postCount(stage))}</span>
                </div>
                <p className="mt-1.5 text-base text-muted-foreground">{stage.goal[lang]}</p>
                <StageLogos stageId={stage.id} className="mt-4" />
                <StageNodes stage={stage} posts={posts} locale={lang} emptyLabel={strings.web.comingSoon} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
