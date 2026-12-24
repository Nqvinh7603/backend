import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CodeExercise } from "@/features/coderun/code-exercise";
import { LabChecklist } from "@/features/labs/lab-progress";
import { PhaseKit } from "@/features/labs/phase-kit";
import { getAllLabs, getLabPhases, getRenderedLab } from "@/features/labs/server/labs";
import { labStrings } from "@/features/labs/strings";
import { getPracticeExercises } from "@/features/practice/server/catalog";
import { isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getAllLabs(params.lang)).map((lab) => ({ lab: lab.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/project/[lab]">): Promise<Metadata> {
  const { lang, lab: slug } = await params;
  if (!isLocale(lang)) return {};
  const lab = (await getAllLabs(lang)).find((item) => item.slug === slug);
  return lab ? { title: `${lab.title}: ${labStrings(lang).title}`, description: lab.task } : {};
}

// Một bài tập: nhiệm vụ, các bước để tick, kết quả phải thấy, thử phá, ba câu agent hỏi lại.
export default async function LabPage({ params }: PageProps<"/[lang]/project/[lab]">) {
  const { lang, lab: slug } = await params;
  if (!isLocale(lang)) notFound();
  const labs = await getAllLabs(lang);
  const index = labs.findIndex((item) => item.slug === slug);
  const rendered = index === -1 ? undefined : await getRenderedLab(lang, slug);
  if (!rendered) notFound();
  const lab = labs[index];
  const phase = (await getLabPhases(lang)).find((item) => item.id === lab.phaseId);
  const text = labStrings(lang);
  const prev = labs[index - 1];
  const next = labs[index + 1];
  const href = (target: string) => localePath(lang, `/project/${target}/`);
  // Bài chạy được gắn với lab này (exercise.properties: lab=<slug>); không có thì không có khối editor.
  const runnable = (await getPracticeExercises(lang)).find((item) => item.lab === lab.slug);

  return (
    <div className="px-4 py-8 sm:px-8 lg:py-10">
      <article className="mx-auto max-w-[44rem]">
        <Link href={localePath(lang, "/project/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          <ArrowLeft className="size-4" />
          {text.all}
        </Link>
        <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-ui text-muted-foreground">
          <span className="tabular-nums">{text.labOf(lab.number, labs.length)}</span>
          {phase && <span>{`${text.phase(phase.number)}: ${phase.title}`}</span>}
        </p>
        <h1 className="mt-1 text-title-sm sm:text-title text-balance text-foreground">{lab.title}</h1>

        <section className="mt-6 rounded-2xl bg-muted px-5 py-4" aria-label={text.task}>
          <p className="text-meta font-semibold text-muted-foreground">{text.task}</p>
          <div className="prose mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: rendered.task }} />
          {rendered.writeYourself && (
            <>
              <p className="mt-3 text-meta font-semibold text-muted-foreground">{text.writeYourself}</p>
              <div className="prose mt-1 max-w-none" dangerouslySetInnerHTML={{ __html: rendered.writeYourself }} />
            </>
          )}
        </section>

        <PhaseKit locale={lang} phaseId={lab.phaseId} />

        <div className="mt-8">
          <LabChecklist locale={lang} slug={lab.slug} steps={rendered.steps} />
        </div>

        {/* Bài có bản chạy được (đề, test ở Spring Boot) thì hiện editor; không có thì khối này không vẽ gì. */}
        {runnable && <CodeExercise locale={lang} slug={runnable.slug} />}

        {rendered.expected && <LabSection title={text.expected} html={rendered.expected} />}
        {rendered.breakIt && <LabSection title={text.breakIt} html={rendered.breakIt} />}
        {rendered.questions.length > 0 && (
          <section className="mt-8" aria-labelledby="lab-questions">
            <h2 id="lab-questions" className="text-subhead text-foreground">
              {text.questions}
            </h2>
            <ol className="mt-3 border-t border-border">
              {rendered.questions.map((question, number) => (
                <li key={number} className="grid grid-cols-[1.75rem_minmax(0,1fr)] border-b border-border py-3 sm:px-2">
                  <span className="text-ui leading-[26px] text-muted-foreground tabular-nums">{number + 1}.</span>
                  <div className="prose max-w-none" dangerouslySetInnerHTML={{ __html: question }} />
                </li>
              ))}
            </ol>
          </section>
        )}

        <Link href={localePath(lang, `/posts/${lab.slug}/`)} className="mt-8 inline-flex h-9 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
          {text.source}
          <ArrowRight className="size-4" />
        </Link>

        <nav aria-label={text.all} className="mt-8 grid grid-cols-2 border-y border-border">
          {prev ? (
            <Link href={href(prev.slug)} rel="prev" className="group flex flex-col gap-0.5 py-4 pr-4 transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                <ArrowLeft className="size-3.5" />
                {text.prev}
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={href(next.slug)} rel="next" className="group flex flex-col items-end gap-0.5 border-l border-border py-4 pl-4 text-right transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-meta text-muted-foreground">
                {text.next}
                <ArrowRight className="size-3.5" />
              </span>
              <span className="line-clamp-2 text-ui font-medium text-foreground group-hover:text-primary">{next.title}</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </article>
    </div>
  );
}

function LabSection({ title, html }: { title: string; html: string }) {
  return (
    <section className="mt-8">
      <h2 className="text-subhead text-foreground">{title}</h2>
      <div className="prose mt-3 max-w-none" dangerouslySetInnerHTML={{ __html: html }} />
    </section>
  );
}
