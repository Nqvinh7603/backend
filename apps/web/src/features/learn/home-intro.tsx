import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { EntryLine } from "./entry-chooser";
import { StageSpecimen } from "./stage-specimen";
import { learnStrings } from "./strings";
import { TracePlayer } from "./trace-player";
import { lessonPath, PATH_HOME, type LessonPart, type StageInfo } from "./types";
import "./learn.css";

// Đầu trang chủ của khách (27/12/2026): học Java backend từ số 0. Bên phải là chính khung "Chạy từng dòng" của bài học, bấm được ngay;
// dưới là sáu chặng, mỗi chặng là hình thứ người học làm ra (cùng hình với trang Lộ trình).
export function HomeIntro({ locale, stages, demo }: { locale: Locale; stages: StageInfo[]; demo: Extract<LessonPart, { kind: "trace" }> | null }) {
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
      <section aria-labelledby="home-stages" className="mt-20">
        <h2 id="home-stages" className="text-title-sm font-semibold text-balance text-foreground sm:text-title sm:font-semibold">
          {text.stagesTitle}
        </h2>
        <EntryLine locale={locale} stages={stages} className="mt-2 text-lead text-muted-foreground" />
        <ol className="home-stages">
          {stages.map((stage) => (
            <li key={stage.id}>
              <Link href={localePath(locale, `${PATH_HOME}#${stage.id}`)} className="home-stage">
                <StageSpecimen locale={locale} stageId={stage.id} />
                <span className="home-stage-title">
                  {stage.number}. {stage.title}
                </span>
                <span className="home-stage-text">{stage.outcome}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
