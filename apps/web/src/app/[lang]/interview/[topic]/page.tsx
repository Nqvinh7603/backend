import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { LearnedCount } from "@/features/interview/learn-button";
import { getInterviewCatalog, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { getStrings, isLocale, localePath } from "@/lib/i18n";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getInterviewCatalog(params.lang)).map((topic) => ({ topic: topic.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]">): Promise<Metadata> {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) return {};
  const topic = (await getInterviewCatalog(lang)).find((item) => item.id === id);
  return topic ? { title: `${topic.title}: ${interviewStrings(lang).hub.title}` } : {};
}

// Phỏng vấn, tầng 2: các bộ câu (mỗi bộ là một bài) của một chủ đề, Junior trước.
export default async function TopicPage({ params }: PageProps<"/[lang]/interview/[topic]">) {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) notFound();
  const topic = (await getInterviewCatalog(lang)).find((item) => item.id === id);
  if (!topic) notFound();
  const text = interviewStrings(lang).hub;
  const levels = getStrings(lang).levels;

  return (
    <PageBody className="max-w-[52rem]">
      <Link href={localePath(lang, "/interview/")} className="inline-flex h-8 items-center gap-1.5 text-[14px] font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {text.all}
      </Link>
      <PageHeader className="mt-3" title={topic.title} lead={`${text.sets(topic.sets.length)}, ${text.questionCount(topic.questionCount)}`} />
      <ol className="mt-6 border-t border-border">
        {topic.sets.map((set) => (
          <li key={set.slug} className="border-b border-border">
            <Link href={questionHref(lang, topic.id, set.slug)} className="group grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-6 py-4 transition-colors hover:bg-item-hover sm:px-2">
              <span className="min-w-0">
                <span className="block text-[16px] leading-6 font-semibold text-foreground group-hover:text-primary">{set.title}</span>
                <span className="mt-1 line-clamp-2 block text-[14px] leading-[22px] text-muted-foreground">{set.description}</span>
                {set.level && <LevelMeter level={set.level} label={levels[set.level]} className="mt-2" />}
              </span>
              <span className="flex items-baseline gap-1 whitespace-nowrap">
                <LearnedCount ids={set.questions.map((question) => question.id)} className="text-[14px] font-semibold text-foreground tabular-nums" />
                <span className="text-[13px] text-muted-foreground">{text.questionCount(set.questions.length).replace(/^\d+\s*/, "")}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </PageBody>
  );
}
