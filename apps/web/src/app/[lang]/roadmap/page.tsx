import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { TechCover } from "@/features/posts/components/tech-cover";
import { getPosts } from "@/features/posts/server/content";
import { stageCoverFamily } from "@/features/posts/tech-logos";
import { StageDisclosure } from "@/features/roadmap/stage-disclosure";
import { StageNodes } from "@/features/roadmap/stage-nodes";
import { StageTrace } from "@/features/roadmap/stage-trace";
import { postCount, stages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/roadmap">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.roadmap } : {};
}

// Lộ trình (phương án A): trace tám chặng ở đầu để thấy cả đường đi, rồi từng chặng với ảnh bìa, mục tiêu và chủ đề.
export default async function RoadmapPage({ params }: PageProps<"/[lang]/roadmap">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const posts = await getPosts(lang);
  const stageLabel = lang === "vi" ? "Chặng" : "Stage";

  return (
    <PageBody className="max-w-[1100px]">
      <PageHeader title={strings.web.menu.roadmap} lead={strings.web.stagesLead} />
      <div className="mt-8">
        <StageTrace locale={lang} strings={strings} hrefFor={(id) => `#${id}`} isAnimated />
      </div>
      <ol className="mt-4">
        {stages.map((stage, index) => (
          <li key={stage.id} id={stage.id} className="scroll-mt-20 pt-14">
            <div className="grid gap-5 sm:grid-cols-[13rem_minmax(0,1fr)] sm:gap-7">
              <TechCover family={stageCoverFamily(stage.id)} className="aspect-[2/1] border border-border" />
              <div className="min-w-0">
                <p className="text-[14px] text-muted-foreground tabular-nums">
                  {stageLabel} {index + 1}
                </p>
                <h2 className="mt-0.5 text-[24px] leading-8 font-bold tracking-[-0.015em] text-foreground">{stage.title[lang].replace(/^\d+\.\s*/, "")}</h2>
                <p className="mt-1.5 text-[16px] leading-7 text-muted-foreground">{stage.goal[lang]}</p>
                <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
                  <LevelMeter level={stage.level} label={strings.levels[stage.level]} />
                  <span className="tabular-nums">{strings.web.posts(postCount(stage))}</span>
                </p>
              </div>
            </div>
            <StageDisclosure id={stage.id} label={lang === "vi" ? `Xem ${postCount(stage)} bài của chặng` : `Show the ${postCount(stage)} posts in this stage`}>
              <StageNodes stage={stage} posts={posts} locale={lang} emptyLabel={strings.web.comingSoon} />
            </StageDisclosure>
          </li>
        ))}
      </ol>
    </PageBody>
  );
}
