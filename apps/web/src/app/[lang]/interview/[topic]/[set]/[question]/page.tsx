import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AnswerHtml } from "@/features/interview/answer-html";
import { LearnButton } from "@/features/interview/learn-button";
import { ReaderLayout } from "@/features/interview/reader";
import { findSet, getInterviewCatalog, questionHref, renderAnswer } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { MermaidDiagrams } from "@/features/posts/components/mermaid-diagrams";
import { ShareButton } from "@/features/share/share-button";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Chỉ [lang] có layout, nên trang này nhận mỗi { lang } và tự sinh đủ chủ đề, bộ, câu.
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getInterviewCatalog(params.lang)).flatMap((topic) => topic.sets.flatMap((set) => set.questions.map((question) => ({ topic: topic.id, set: set.slug, question: question.slug }))));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]/[set]/[question]">): Promise<Metadata> {
  const { lang, topic, set, question } = await params;
  if (!isLocale(lang)) return {};
  const found = await findSet(lang, topic, set);
  const item = found?.set.questions.find((entry) => entry.slug === question);
  if (!found || !item) return {};
  const url = absoluteUrl(questionHref(lang, topic, set, question));
  const description = found.set.title;
  return {
    title: item.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title: item.title, description, locale: lang === "vi" ? "vi_VN" : "en_US" },
    twitter: { card: "summary", title: item.title, description },
  };
}

// Phỏng vấn, tầng 3: một câu hỏi có URL riêng. Câu hỏi là tiêu đề, trả lời ngắn trước, chi tiết sau, câu trước / câu tiếp.
export default async function QuestionPage({ params }: PageProps<"/[lang]/interview/[topic]/[set]/[question]">) {
  const { lang, topic: topicId, set: setSlug, question: questionSlug } = await params;
  if (!isLocale(lang)) notFound();
  const found = await findSet(lang, topicId, setSlug);
  if (!found) notFound();
  const { topic, set } = found;
  const index = set.questions.findIndex((item) => item.slug === questionSlug);
  if (index === -1) notFound();
  const question = set.questions[index];
  const text = interviewStrings(lang).reader;
  const levels = getStrings(lang).levels;
  const answer = await renderAnswer(question.markdown);
  const href = (slug: string) => questionHref(lang, topic.id, set.slug, slug);
  const items = set.questions.map((item) => ({ id: item.id, slug: item.slug, title: item.title, level: item.level, href: href(item.slug) }));
  const prev = set.questions[index - 1];
  const next = set.questions[index + 1];
  const shareUrl = absoluteUrl(href(question.slug));
  const nextSet = next ? undefined : topic.sets[topic.sets.findIndex((item) => item.slug === set.slug) + 1];

  return (
    <ReaderLayout locale={lang} topic={topic} setTitle={set.title} setHref={questionHref(lang, topic.id, set.slug)} items={items} current={question.slug}>
      <article>
        <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[14px] text-muted-foreground">
          <span className="tabular-nums">{text.questionOf(index + 1, set.questions.length)}</span>
          {question.level && <LevelMeter level={question.level} label={levels[question.level]} className="text-[14px]" />}
        </p>
        <h1 className="mt-2 text-[24px] leading-8 font-bold tracking-[-0.015em] text-balance text-foreground sm:text-[28px] sm:leading-9">{question.title}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <LearnButton id={question.id} labels={{ markLearned: text.markLearned, learned: text.learned }} />
          <ShareButton locale={lang} url={shareUrl} title={question.title} description={set.title} />
        </div>
        <div className="mt-6 border-t border-border pt-6">
          {answer.short || answer.details ? <AnswerHtml short={answer.short} details={answer.details} shortLabel={text.short} detailsLabel={text.details} /> : <p className="text-[15px] text-muted-foreground">{text.noAnswer}</p>}
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href={`${localePath(lang, `/posts/${set.slug}/`)}#${question.id}`} className="inline-flex h-9 items-center gap-1.5 text-[15px] font-medium text-primary underline-offset-4 hover:underline">
            {text.source}
            <ArrowRight className="size-4" />
          </Link>
          <ShareButton locale={lang} url={shareUrl} title={question.title} description={set.title} className="-mr-2.5" />
        </div>
        <nav aria-label={text.list} className="mt-8 grid grid-cols-2 border-y border-border">
          {prev ? (
            <Link href={href(prev.slug)} rel="prev" className="group flex flex-col gap-0.5 py-4 pr-4 transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                <ArrowLeft className="size-3.5" />
                {text.prev}
              </span>
              <span className="line-clamp-2 text-[15px] font-medium text-foreground group-hover:text-primary">{prev.title}</span>
            </Link>
          ) : (
            <span />
          )}
          {next || nextSet ? (
            <Link href={next ? href(next.slug) : questionHref(lang, topic.id, nextSet!.slug)} rel="next" className="group flex flex-col items-end gap-0.5 border-l border-border py-4 pl-4 text-right transition-colors hover:bg-item-hover sm:px-3">
              <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                {next ? text.next : text.nextSet}
                <ArrowRight className="size-3.5" />
              </span>
              <span className="line-clamp-2 text-[15px] font-medium text-foreground group-hover:text-primary">{next ? next.title : nextSet!.title}</span>
            </Link>
          ) : (
            <span />
          )}
        </nav>
      </article>
      <MermaidDiagrams />
    </ReaderLayout>
  );
}
