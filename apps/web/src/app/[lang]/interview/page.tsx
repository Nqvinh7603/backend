import { BarChart3, Layers, MessageCircleQuestion, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { InterviewTabs } from "@/features/interview/interview-header";
import { getGroupSummaries, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid, TopicGridView } from "@/features/interview/topic-grid";
import { GroupIcon } from "@/features/interview/topic-icon";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1: hero (số câu, số nhóm, cấp độ, ô tìm) rồi lưới bảy thẻ nhóm (groups.ts) theo thứ tự học.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const groups = await getGroupSummaries(lang);
  const total = groups.reduce((sum, group) => sum + group.questionCount, 0);
  const topics = groups.map(({ topics: members, ...group }) => ({ ...group, keywords: members.map((topic) => topic.title).join(" "), href: questionHref(lang, group.id) }));
  const icons = Object.fromEntries(groups.map((group) => [group.id, <GroupIcon key={group.id} group={group.id} />]));
  const stats = [
    { icon: MessageCircleQuestion, value: total, label: text.stats.questions },
    { icon: Layers, value: groups.length, label: text.stats.topics },
    { icon: BarChart3, value: 3, label: text.stats.levels },
  ];

  const gridProps = {
    locale: lang,
    topics,
    icons,
    labels: { search: text.search, clear: text.clearSearch, results: text.results, questions: text.questionsLabel, details: text.details, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } },
    hero: (
            <>
          <p className="inline-flex h-7 items-center gap-1.5 border border-primary/30 bg-primary-light px-2.5 text-meta font-semibold text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {text.pill}
          </p>
          <h1 className="mt-4 text-title-sm text-foreground sm:text-title lg:text-display">
            {text.heroTitle[0]} <span className="text-primary">{text.heroTitle[1]}</span>
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-lead text-pretty text-muted-foreground">{text.heroLead}</p>
          <dl className="mx-auto mt-7 grid max-w-md grid-cols-3 border border-border bg-card">
            {stats.map(({ icon: Icon, value, label }, index) => (
              <div key={label} className={index ? "border-l border-border px-3 py-3" : "px-3 py-3"}>
                <dt className="sr-only">{label}</dt>
                <dd className="flex items-center justify-center gap-2.5">
                  <Icon className="size-5 shrink-0 text-primary max-sm:hidden" aria-hidden="true" />
                  <span className="text-left">
                    <span className="block text-item font-bold text-foreground tabular-nums">{value}</span>
                    <span className="block text-caption text-muted-foreground" aria-hidden="true">
                      {label}
                    </span>
                  </span>
                </dd>
              </div>
            ))}
          </dl>
            </>
    ),
  };

  return (
    <div className="px-4 pb-12 sm:px-8">
      <div className="mx-auto max-w-[1180px]">
        <InterviewTabs locale={lang} active="topics" className="pt-4" />
        <Suspense fallback={<TopicGridView {...gridProps} />}>
          <TopicGrid {...gridProps} />
        </Suspense>
      </div>
    </div>
  );
}
