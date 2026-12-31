import Link from "next/link";
import { Button } from "@/components/ui/button";
import { localePath, type Locale } from "@/lib/i18n";
import { HomePath } from "./home-path";
import { learnStrings } from "./strings";
import { TracePlayer } from "./trace-player";
import { lessonPath, PATH_HOME, type LessonPart, type NextStageInfo, type StageInfo } from "./types";
import "./learn.css";

// Đầu trang chủ của khách (27/12/2026): học Java backend từ số 0. Bên phải là chính khung "Chạy từng dòng" của bài học, bấm được ngay;
// dưới là con đường mười hai trạm (home-path.tsx).
export function HomeIntro({ locale, stages, nextStages, demo }: { locale: Locale; stages: StageInfo[]; nextStages: NextStageInfo[]; demo: Extract<LessonPart, { kind: "trace" }> | null }) {
  const strings = learnStrings(locale);
  const text = strings.home;
  const first = stages[0]?.lessons[0];
  return (
    <>
      {/* Chia cột theo bề rộng phần nội dung: thanh bên mở ở màn 1243 chỉ còn hơn 900 px, khung code hẹp lại và tự xếp dọc. */}
      <section aria-labelledby="home-title" className="@container">
        <div className="grid grid-cols-1 items-center gap-x-10 gap-y-8 @min-[52rem]:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] @min-[68rem]:gap-x-14 @min-[68rem]:grid-cols-[minmax(0,1fr)_minmax(0,40rem)]">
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
            <p className="mt-3 text-desc text-pretty text-muted-foreground">{text.note}</p>
          </div>
          {demo && <TracePlayer locale={locale} lines={demo.lines} steps={demo.steps} stdin={demo.stdin} code={demo.code} startAt={4} />}
        </div>
      </section>
      <HomePath locale={locale} stages={stages} nextStages={nextStages} />
    </>
  );
}
