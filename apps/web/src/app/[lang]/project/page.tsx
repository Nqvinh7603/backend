import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { LabCount } from "@/features/labs/lab-progress";
import { PhaseKitLink } from "@/features/labs/phase-kit";
import { getLabPhases, PROJECT_INTRO_SLUG } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { PracticeCatalog, PracticeView } from "@/features/practice/practice-catalog";
import { PracticeTracks, TracksView } from "@/features/practice/practice-tracks";
import { getPracticeSummaries } from "@/features/practice/server/catalog";
import { practiceStrings } from "@/features/practice/strings";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { SqlExerciseList } from "@/features/sql-practice/sql-exercise-list";
import { isLocale, localePath } from "@/lib/i18n";
import { areaNames, type Area } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/project">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: labStrings(lang).title, description: practiceStrings(lang).pageLead } : {};
}

// Bài tập, hai phần: Luyện code (tab Java: bài chạy được, lọc theo chủ đề / độ khó / loại / trạng thái; tab SQL) rồi Dự án MiniWallet
// (các bài "Tự tay làm" theo chặng, mỗi dòng một bài, số bước đã tick bên phải). Neo trái như các trang làm việc khác.
export default async function LabsPage({ params }: PageProps<"/[lang]/project">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = labStrings(lang);
  const practice = practiceStrings(lang);
  const [phases, exercises] = await Promise.all([getLabPhases(lang), getPracticeSummaries(lang)]);
  const sqlExercises = getSqlExercises(lang);
  const topics = [...new Set(exercises.map((item) => item.topic))].map((value) => ({ value, label: areaNames[value as Area]?.[lang] ?? value }));

  return (
    <PageBody className="mx-0 max-w-[60rem]">
      <PageHeader title={text.title} lead={practice.pageLead} />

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
                      <span className="block text-ui leading-6 font-semibold text-foreground group-hover:text-primary">{lab.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-desc text-muted-foreground">{lab.task}</span>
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
    </PageBody>
  );
}
