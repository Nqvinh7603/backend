import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { ArrowDown, LockKeyhole } from "lucide-react";
import { labAccess } from "@/features/labs/access";
import { LabCount } from "@/features/labs/lab-progress";
import { PhaseKitLink } from "@/features/labs/phase-kit";
import { getLabPhases, PROJECT_INTRO_SLUG } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { PracticeCatalog, PracticeView } from "@/features/practice/practice-catalog";
import { PracticeStatusProvider } from "@/features/practice/practice-status";
import { ExerciseKinds } from "@/features/practice/exercise-kinds";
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

// Bài tập: một tên trang + một câu (người mở được Review PR thấy thêm hàng tab Viết code · Review PR · Dự án,
// features/practice/exercise-kinds.tsx), rồi thẳng vào danh sách Luyện code (thanh công cụ Java | SQL, tìm, Bộ lọc; dòng tiến
// độ; nhóm theo chủ đề), sau đó Dự án MiniWallet (các bài "Tự tay làm" theo chặng; link neo #miniwallet ở đầu trang).
// Neo trái như các trang làm việc khác. Vùng nội dung từ 64rem (1440 cả khi sidebar mở): cột phải dính (tiến độ,
// "Tiếp tục", cách chấm bài). Hẹp hơn: tiến độ + "Tiếp tục" nằm SAU danh sách (bài đầu tiên phải thấy ngay khi mở
// trang), cách chấm bài ở cuối trang. Container query nên theo bề ngang thật của vùng nội dung.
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
        {/* Ba hàng đầu: tên trang, hàng tab, danh sách. Cột phải trải qua cả ba; khi danh sách còn ngắn (đang tải) phần
            cột phải dư ra phải dồn vào hàng danh sách (1fr), không chia đều cho hàng tên trang và hàng tab (lỗi 13/12/2026:
            tên trang và hàng tab tụt xuống ~50px, gạch chân tab rời khỏi chữ mỗi lần đổi tab). */}
        <div className="grid grid-cols-[minmax(0,1fr)] @min-[64rem]:grid-cols-[minmax(0,1fr)_18rem] @min-[64rem]:grid-rows-[auto_auto_1fr] @min-[64rem]:gap-x-10 @min-[96rem]:grid-cols-[minmax(0,68rem)_22rem] @min-[96rem]:gap-x-16">
          <ExerciseKinds
            locale={lang}
            header={<PageHeader title={text.title} lead={practice.pageLead} />}
            projectLink={
              <a href="#miniwallet" className="inline-flex min-h-6 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
                {practice.projectTitle}
                <ArrowDown className="size-4" aria-hidden="true" />
              </a>
            }
            code={
              <>
                {/* Java: bài chạy trên máy chủ (features/practice); SQL: PostgreSQL trong trình duyệt (features/sql-practice). */}
                <Suspense fallback={<TracksView locale={lang} counts={{ java: exercises.length, sql: sqlExercises.length }} java={<PracticeView locale={lang} items={exercises} topics={topics} />} sql={null} />}>
                  <PracticeTracks
                    locale={lang}
                    counts={{ java: exercises.length, sql: sqlExercises.length }}
                    java={<PracticeCatalog locale={lang} items={exercises} topics={topics} />}
                    sql={<SqlExerciseList locale={lang} exercises={sqlExercises} />}
                  />
                </Suspense>
              </>
            }
            rail={
              <aside aria-label={practice.rail.label} className="mt-12 max-w-[60rem] @min-[64rem]:col-start-2 @min-[64rem]:row-span-3 @min-[64rem]:row-start-1 @min-[64rem]:mt-0 @min-[64rem]:max-w-none">
                <div className="grid gap-3 @min-[40rem]:grid-cols-2 scrollbar-clean @min-[64rem]:sticky @min-[64rem]:top-20 @min-[64rem]:max-h-[calc(100dvh-6rem)] @min-[64rem]:grid-cols-1 @min-[64rem]:content-start @min-[64rem]:gap-4 @min-[64rem]:overflow-y-auto @min-[64rem]:pb-6">
                  <ProjectRail locale={lang} java={exercises.map(({ slug, title }) => ({ slug, title }))} sql={sqlExercises.map(({ slug, title }) => ({ slug, title }))} phases={railPhases} />
                  <GradingNote locale={lang} className="hidden @min-[64rem]:block" />
                </div>
              </aside>
            }
            project={
              <>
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
                <GradingNote locale={lang} className="mt-14 max-w-prose @min-[64rem]:hidden" />
              </>
            }
          />
        </div>
      </PracticeStatusProvider>
    </PageBody>
  );
}
