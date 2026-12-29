import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LockKeyhole } from "lucide-react";
import { labAccess } from "@/features/labs/access";
import { LabCount } from "@/features/labs/lab-progress";
import { PhaseKitLink } from "@/features/labs/phase-kit";
import { getLabPhases, PROJECT_INTRO_SLUG } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { PracticeCatalog, PracticeView } from "@/features/practice/practice-catalog";
import { PracticeStatusProvider } from "@/features/practice/practice-status";
import { ExerciseKinds } from "@/features/practice/exercise-kinds";
import type { HubData } from "@/features/practice/exercise-hub";
import { GradingNote } from "@/features/practice/project-rail";
import { PracticeTracks, TracksView } from "@/features/practice/practice-tracks";
import { getPublicPlans } from "@/features/pro/server/plans";
import { WEEK_PLAN } from "@/features/pro/trust";
import { effectivePrice, type ProPlan } from "@/features/pro/types";
import type { EntryPrice } from "@/features/practice/hub-model";
import { getPracticeStarter, getPracticeSummaries } from "@/features/practice/server/catalog";
import type { PracticeSummary } from "@/features/practice/types";
import { practiceStrings } from "@/features/practice/strings";
import { getSqlExercise, getSqlExercises } from "@/features/sql-practice/server/catalog";
import type { SqlExerciseSummary } from "@/features/sql-practice/types";
import { SqlExerciseList } from "@/features/sql-practice/sql-exercise-list";
import { oneLine } from "@/features/previews/summary";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import { areaNames, type Area } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/project">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: labStrings(lang).title, description: practiceStrings(lang).pageLead } : {};
}

// Bài tập (13/12/2026, chủ dự án: "bài tập là phần ăn tiền"): tên trang + một câu, khối "bài tiếp theo" (nút chính và
// code mẫu thật của bài), một thẻ cho mỗi loại bài (thẻ cũng là tab khi người xem mở được loại bài có cổng), rồi danh sách
// Luyện code (Java | SQL), Dự án MiniWallet theo chặng, cách chấm bài thu gọn ở cuối (features/practice/exercise-kinds.tsx).
// Một cột neo trái, không cột phải: tiến độ và "Tiếp tục" đã nằm trong khối đầu và các thẻ.
export default async function LabsPage({ params }: PageProps<"/[lang]/project">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = labStrings(lang);
  const practice = practiceStrings(lang);
  const [phases, exercises, plans] = await Promise.all([getLabPhases(lang), getPracticeSummaries(lang), getPublicPlans(lang)]);
  const sqlExercises = getSqlExercises(lang);
  const topics = [...new Set(exercises.map((item) => item.topic))].map((value) => ({ value, label: areaNames[value as Area]?.[lang] ?? value }));
  const hub = { ...(await hubData(lang, exercises, sqlExercises, phases)), entry: entryPrice(plans) };

  return (
    <div className="@container">
      <PracticeStatusProvider locale={lang}>
        <div className="flex flex-col">
          <ExerciseKinds
            locale={lang}
            title={text.title}
            lead={practice.pageLead}
            hub={hub}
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
            grading={<GradingNote locale={lang} collapsible className="mt-14 max-w-prose" />}
            project={
              <>
                <section className="mt-14" aria-labelledby="miniwallet">
                  <h2 id="miniwallet" className="scroll-mt-20 text-heading text-foreground">
                    {practice.projectTitle}
                  </h2>
                  <p className="mt-1 max-w-prose text-desc text-muted-foreground">{practice.projectLead}</p>
                  <p className="mt-2 max-w-prose text-desc text-muted-foreground">
                    {practice.courseNote}{" "}
                    <Link href={localePath(lang, "/courses/ewallet/")} prefetch={false} className="font-semibold text-primary underline-offset-4 hover:underline">
                      {practice.courseLink}
                    </Link>
                    .
                  </p>
                  <Link href={localePath(lang, `/posts/${PROJECT_INTRO_SLUG}/`)} className="mt-1 inline-flex h-9 items-center text-ui font-semibold text-primary underline-offset-4 hover:underline">
                    {text.intro}
                  </Link>
                </section>
                {phases.map((phase) => (
                  <section key={phase.id} className="mt-8" aria-labelledby={phase.id}>
                    <h3 id={phase.id} className="text-subhead text-foreground">
                      {`${text.phase(phase.number)}: ${phase.title}`}
                    </h3>
                    <p className="mt-1 text-desc text-muted-foreground">{phase.goal}</p>
                    <p className="mt-1 text-meta text-muted-foreground">{phase.stack.replaceAll(" · ", ", ")}</p>
                    <PhaseKitLink locale={lang} phaseId={phase.id} />
                    {phase.labs.length ? (
                      <ol className="mt-4 divide-y divide-border overflow-clip rounded-2xl border border-border bg-card">
                        {phase.labs.map((lab) => (
                          <li key={lab.slug}>
                            <Link href={localePath(lang, `/project/${lab.slug}/`)} className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-start gap-x-3 px-4 py-3.5 transition-colors hover:bg-item-hover">
                              <span className="text-desc text-muted-foreground tabular-nums">{String(lab.number).padStart(2, "0")}</span>
                              <span className="min-w-0">
                                <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">
                                  {lab.title}
                                  {labAccess(lab.slug) !== "free" && (
                                    <span className="ml-2 inline-flex items-center gap-1 align-middle text-meta font-normal text-muted-foreground">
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
                      <p className="mt-4 rounded-2xl border border-border bg-card px-4 py-4 text-ui text-muted-foreground">{text.comingSoon}</p>
                    )}
                  </section>
                ))}
              </>
            }
          />
        </div>
      </PracticeStatusProvider>
    </div>
  );
}

// Khối "bài tiếp theo" xem trước code mẫu thật của bài (Main.java, câu SQL mẫu): vài dòng đầu, bỏ package / import.
// Bài pro_only không bao giờ có code mẫu trong HTML (khách và thành viên chỉ thấy tên và một dòng tóm tắt).
const PREVIEW_LINES = 14;

function previewLines(code: string) {
  const lines = code.replace(/\r/g, "").split("\n");
  const start = lines.findIndex((line) => line.trim() && !/^(package|import)\s/.test(line.trim()));
  return lines.slice(Math.max(start, 0), Math.max(start, 0) + PREVIEW_LINES);
}

async function hubData(lang: Locale, exercises: PracticeSummary[], sql: SqlExerciseSummary[], phases: Awaited<ReturnType<typeof getLabPhases>>): Promise<HubData> {
  const java = await Promise.all(exercises.filter((item) => item.access !== "pro_only").map(async (item) => [`java:${item.slug}`, await getPracticeStarter(item.slug)] as const));
  const queries = sql.filter((item) => item.access !== "pro_only").map((item) => [`sql:${item.slug}`, getSqlExercise(lang, item.slug)?.starter ?? null] as const);
  const previews = Object.fromEntries([...java, ...queries].flatMap(([key, code]) => (code ? [[key, previewLines(code)]] : [])));
  return {
    java: exercises.map(({ slug, title, access, difficulty, minutes }) => ({ slug, title, access, difficulty, minutes })),
    sql: sql.map(({ slug, title, access, difficulty, minutes }) => ({ slug, title, access, difficulty, minutes })),
    labs: phases.flatMap((phase) => phase.labs.map((lab) => ({ slug: lab.slug, title: lab.title, access: labAccess(lab.slug), total: lab.steps.length, phase: phase.number, task: labAccess(lab.slug) === "pro_only" ? oneLine(lab.task) : lab.task }))),
    phases: phases.map(({ id, number, title }) => ({ id, number, title })),
    previews,
  };
}

// Giá vào cửa cho dải mời Pro: gói 7 ngày theo /api/pro/plans (giá đang áp). API chưa trả lời (hay lúc build) thì không ghi giá.
function entryPrice(plans: ProPlan[] | null): EntryPrice | null {
  const week = plans?.find((plan) => plan.code === WEEK_PLAN);
  return week && week.days ? { priceVnd: effectivePrice(week).price, days: week.days } : null;
}
