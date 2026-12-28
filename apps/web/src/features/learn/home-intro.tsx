import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { stageLook } from "@/features/roadmap/stage-look";
import { localePath, type Locale } from "@/lib/i18n";
import { EntryChooser } from "./entry-chooser";
import { learnStrings } from "./strings";
import { TracePlayer } from "./trace-player";
import { lessonPath, PATH_HOME, type LessonPart, type NextStageInfo, type StageInfo } from "./types";
import "./learn.css";

// Đầu trang chủ của khách (27/12/2026): học Java backend từ số 0. Bên phải là chính khung "Chạy từng dòng" của bài học, bấm được ngay;
// dưới là "Bạn đang ở đâu?", sáu chặng đầu kèm việc tự làm được sau mỗi chặng, và một hàng ngắn cho sáu chặng sau.
export function HomeIntro({ locale, stages, nextStages, demo }: { locale: Locale; stages: StageInfo[]; nextStages: NextStageInfo[]; demo: Extract<LessonPart, { kind: "trace" }> | null }) {
  const strings = learnStrings(locale);
  const text = strings.home;
  const first = stages[0]?.lessons[0];
  return (
    <>
      <section aria-labelledby="home-title" className="grid grid-cols-1 items-center gap-x-14 gap-y-8 min-[75rem]:grid-cols-[minmax(0,1fr)_minmax(0,40rem)]">
        <div className="min-w-0">
          <h1 id="home-title" className="text-hero-sm text-balance text-foreground sm:text-display sm:font-semibold">
            {text.title}
          </h1>
          <p className="mt-4 max-w-xl text-lead text-pretty text-muted-foreground">{text.lead}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {first && (
              <Button asChild size="lg" variant="cta" className="h-12 px-5">
                <Link href={localePath(locale, lessonPath(first.slug))}>{text.start}</Link>
              </Button>
            )}
            <Button asChild size="lg" variant="outline" className="h-12 px-5">
              <Link href={localePath(locale, PATH_HOME)}>{text.path}</Link>
            </Button>
          </div>
          <p className="mt-3 text-desc text-muted-foreground">{text.note}</p>
        </div>
        {demo && <TracePlayer locale={locale} lines={demo.lines} steps={demo.steps} stdin={demo.stdin} startAt={4} />}
      </section>
      <div className="mt-14">
        <EntryChooser locale={locale} stages={stages} />
      </div>
      <section aria-labelledby="home-stages" className="mt-14">
        <h2 id="home-stages" className="text-subhead text-foreground">
          {text.stagesTitle}
        </h2>
        <ol className="stage-cards">
          {stages.map((stage) => {
            const look = stageLook(stage.id);
            return (
              <li key={stage.id} data-nb-book={look.cover} style={techStyle(look.art)}>
                <Link href={localePath(locale, `${PATH_HOME}#${stage.id}`)} className="stage-card">
                  <span className="stage-card-top">
                    <span className="stage-card-number">{stage.number}</span>
                    <TopicArt art={look.art} className="stage-card-art" />
                  </span>
                  <span className="stage-card-title">{stage.title}</span>
                  <span className="stage-card-text">{stage.outcome}</span>
                  <ArrowRight className="stage-card-arrow" aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ol>
        <h3 className="mt-8 text-item text-foreground">{text.nextTitle}</h3>
        <ol start={nextStages[0].number} className="stage-links">
          {nextStages.map((stage) => {
            const look = stageLook(stage.id);
            return (
              <li key={stage.id} data-nb-book={look.cover} style={techStyle(look.art)}>
                <Link href={localePath(locale, `${PATH_HOME}#${stage.id}`)} className="stage-link">
                  <TopicArt art={look.art} className="entry-art" />
                  <span className="min-w-0">
                    {stage.number}. {stage.title}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
