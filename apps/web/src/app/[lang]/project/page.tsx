import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { LockKeyhole } from "lucide-react";
import { labAccess } from "@/features/labs/access";
import { LabCount } from "@/features/labs/lab-progress";
import { PhaseKitLink } from "@/features/labs/phase-kit";
import { getLabPhases, PROJECT_INTRO_SLUG } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { PracticeCatalog, PracticeView } from "@/features/practice/practice-catalog";
import { PracticeStatusProvider } from "@/features/practice/practice-status";
import { GradingNote, ProjectRail } from "@/features/practice/project-rail";
import { PracticeTracks, TracksView } from "@/features/practice/practice-tracks";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { practiceStrings } from "@/features/practice/strings";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { SqlExerciseList } from "@/features/sql-practice/sql-exercise-list";
import { oneLine } from "@/features/previews/summary";
import { isLocale, localePath } from "@/lib/i18n";
import { areaNames, type Area } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/project">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: labStrings(lang).title, description: practiceStrings(lang).pageLead } : {};
}

// Bài tập, hai phần: Luyện code (tab Java: bài chạy được, lọc theo chủ đề / độ khó / loại / trạng thái; tab SQL) rồi Dự án MiniWallet
// (các bài "Tự tay làm" theo chặng, mỗi dòng một bài, số bước đã tick bên phải). Neo trái như các trang làm việc khác.
// Vùng nội dung từ 72rem (1440 sidebar thu gọn, từ 1600 cả khi mở): thêm cột phải dính (tiến độ, "Tiếp tục", cách chấm
// bài). Hẹp hơn: tiến độ + "Tiếp tục" nằm trên danh sách, cách chấm bài ở cuối trang. Dùng container query nên theo
// bề ngang thật của vùng nội dung, đúng cả khi sidebar mở lẫn thu gọn.
export default async function LabsPage({ params }: PageProps<"/[lang]/project">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = labStrings(lang);
  const practice = practiceStrings(lang);
  const [phases, exercises] = await Promise.all([getLabPhases(lang), getPracticeSummaries(lang)]);
  const sqlExercises = getSqlExercises(lang);
  const topics = [...new Set(exercises.map((item) => item.topic))].map((value) => ({ value, label: areaNames[value as Area]?.[lang] ?? value }));

  const railPhases = phases.map((phase) => ({ id: phase.id, number: phase.number, title: phase.title, labs: phase.labs.map((lab) => ({ slug: lab.slug, title: lab.title, total: lab.steps.length })) }));

  return (
    <PageBody className="@container mx-0 max-w-[104rem]">
      <PracticeStatusProvider locale={lang}>
        <div className="grid grid-cols-[minmax(0,1fr)] @min-[72rem]:grid-cols-[minmax(0,1fr)_19rem] @min-[72rem]:gap-x-12 @min-[96rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[96rem]:gap-x-16">
          <PageHeader title={text.title} lead={practice.pageLead} className="@min-[72rem]:col-start-1" />
          <aside aria-label={practice.rail.label} className="mt-8 max-w-[60rem] @min-[72rem]:col-start-2 @min-[72rem]:row-span-2 @min-[72rem]:row-start-1 @min-[72rem]:mt-0 @min-[72rem]:max-w-none">
            <div className="grid gap-3 @min-[40rem]:grid-cols-2 scrollbar-clean @min-[72rem]:sticky @min-[72rem]:top-20 @min-[72rem]:max-h-[calc(100dvh-6rem)] @min-[72rem]:grid-cols-1 @min-[72rem]:content-start @min-[72rem]:gap-4 @min-[72rem]:overflow-y-auto @min-[72rem]:pb-6">
              <ProjectRail locale={lang} java={exercises.map(({ slug, title }) => ({ slug, title }))} sql={sqlExercises.map(({ slug, title }) => ({ slug, title }))} phases={railPhases} />
              <GradingNote locale={lang} className="hidden @min-[72rem]:block" />
            </div>
          </aside>
          <div className="max-w-[60rem] min-w-0 @min-[72rem]:col-start-1 @min-[72rem]:max-w-none">
            <section className="mt-10" aria-labelledby="practice">
              <h2 id="practice" className="scroll-mt-20 text-heading text-foreground">
                {practice.sectionTitle}
              </h2>
              <p className="mt-1 max-w-prose text-desc text-muted-foreground">{practice.sectionLead}</p>
              {/* Java: bài chạy trên máy chủ (features/practice); SQL: PostgreSQL trong trình duyệt (features/sql-practice). */}
              <Suspense fallback={<TracksView locale={lang} counts={{ java: exercises.length, sql: sqlExercises.length }} java={<PracticeView locale={lang} items={exercises} topics={topics} />} sql={null} />}>
                <PracticeTracks
                  locale={lang}
                  counts={{ java: exercises.length, sql: sqlExercises.length }}
                  java={<PracticeCatalog locale={lang} items={exercises} topics={topics} />}
                  sql={<SqlExerciseList locale={lang} exercises={sqlExercises} />}
                />
              </Suspense>
            </section>

            <section className="mt-14" aria-labelledby="miniwallet">
              <h2 id="miniwallet" className="scroll-mt-20 text-heading text-foreground">
                {practice.projectTitle}
              </h2>
              <p className="mt-1 max-w-prose text-desc text-muted-foreground">{practice.projectLead}</p>
              <Link href={localePath(lang, `/posts/${PROJECT_INTRO_SLUG}/`)} className="mt-1 inline-flex h-9 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {text.intro}
              </Link>
            </section>
            {phases.map((phase) => (
              <section key={phase.id} className="mt-8" aria-labelledby={phase.id}>
                <p className="text-meta text-muted-foreground tabular-nums">{text.phase(phase.number)}</p>
                <h3 id={phase.id} className="mt-0.5 text-subhead text-foreground">
                  {phase.title}
                </h3>
                <p className="mt-1 text-desc text-muted-foreground">{phase.goal}</p>
                <p className="mt-1 font-mono text-meta text-muted-foreground">{phase.stack}</p>
                <PhaseKitLink locale={lang} phaseId={phase.id} />
                {phase.labs.length ? (
                  <ol className="mt-4 border-t border-border">
                    {phase.labs.map((lab) => (
                      <li key={lab.slug} className="border-b border-border">
                        <Link href={localePath(lang, `/project/${lab.slug}/`)} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 py-3.5 transition-colors hover:bg-item-hover sm:px-2">
                          <span className="text-desc text-muted-foreground tabular-nums">{String(lab.number).padStart(2, "0")}</span>
                          <span className="min-w-0">
                            <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">
                              {lab.title}
                              {labAccess(lab.slug) !== "free" && (
                                <span className="ml-2 inline-flex items-center gap-1 align-middle text-meta font-medium text-primary">
                                  <LockKeyhole className="size-3" aria-hidden="true" />
                                  {labAccess(lab.slug) === "pro_only" ? practiceStrings(lang).proOnly : practiceStrings(lang).pro}
                                </span>
                              )}
                            </span>
                            {/* Bài pro_only: chỉ một dòng tóm tắt của nhiệm vụ (trang này mở cho khách). */}
                            <span className="mt-0.5 line-clamp-2 block text-desc text-muted-foreground">{labAccess(lab.slug) === "pro_only" ? oneLine(lab.task) : lab.task}</span>
                          </span>
                          <LabCount locale={lang} slug={lab.slug} total={lab.steps.length} className="text-meta leading-6 whitespace-nowrap text-muted-foreground tabular-nums" />
                        </Link>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-4 border-y border-border py-4 text-ui text-muted-foreground">{text.comingSoon}</p>
                )}
              </section>
            ))}
            <GradingNote locale={lang} className="mt-14 max-w-prose @min-[72rem]:hidden" />
          </div>
        </div>
      </PracticeStatusProvider>
    </PageBody>
  );
}
