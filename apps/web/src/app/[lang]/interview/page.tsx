import { BarChart3, Layers, MessageCircleQuestion, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InterviewTabs } from "@/features/interview/interview-header";
import { getTopicSlugs, getTopicSummaries, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid } from "@/features/interview/topic-grid";
import { TopicIcon } from "@/features/interview/topic-icon";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1: hero (số câu, chủ đề, cấp độ, ô tìm) rồi lưới thẻ chủ đề theo thứ tự học.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const [summaries, slugs] = await Promise.all([getTopicSummaries(lang), getTopicSlugs(lang)]);
  const total = summaries.reduce((sum, topic) => sum + topic.questionCount, 0);
  const topics = summaries.map((topic) => ({ ...topic, href: questionHref(lang, topic.id), slugs: slugs[topic.id] ?? [] }));
  const icons = Object.fromEntries(summaries.map((topic) => [topic.id, <TopicIcon key={topic.id} topic={topic.id} />]));
  const stats = [
    { icon: MessageCircleQuestion, value: total, label: text.stats.questions },
    { icon: Layers, value: summaries.length, label: text.stats.topics },
    { icon: BarChart3, value: 3, label: text.stats.levels },
  ];

  return (
    <div className="px-4 pb-12 sm:px-8">
      <div className="mx-auto max-w-[1180px]">
        <InterviewTabs locale={lang} active="topics" className="pt-4" />
        <TopicGrid
          locale={lang}
          topics={topics}
          icons={icons}
          labels={{ search: text.search, questions: text.questionsLabel, details: text.details, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } }}
          hero={
            <>
          <p className="inline-flex h-7 items-center gap-1.5 border border-primary/30 bg-primary-light px-2.5 text-[13px] font-medium text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {text.pill}
          </p>
          <h1 className="mt-4 text-[32px] leading-10 font-bold tracking-[-0.02em] text-foreground sm:text-[40px] sm:leading-[48px]">
            {text.heroTitle[0]} <span className="text-primary">{text.heroTitle[1]}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-[15px] leading-6 text-pretty text-muted-foreground sm:text-[16px] sm:leading-[26px]">{text.heroLead}</p>
          <dl className="mx-auto mt-7 grid max-w-md grid-cols-3 border border-border bg-card">
            {stats.map(({ icon: Icon, value, label }, index) => (
              <div key={label} className={index ? "border-l border-border px-3 py-3" : "px-3 py-3"}>
                <dt className="sr-only">{label}</dt>
                <dd className="flex items-center justify-center gap-2.5">
                  <Icon className="size-5 shrink-0 text-primary max-sm:hidden" aria-hidden="true" />
                  <span className="text-left">
                    <span className="block text-[18px] leading-6 font-bold text-foreground tabular-nums">{value}</span>
                    <span className="block text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase" aria-hidden="true">
                      {label}
                    </span>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
            </>
          }
        />
      </div>
    </div>
  );
}
