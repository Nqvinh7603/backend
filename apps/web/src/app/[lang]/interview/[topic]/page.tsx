import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { getInterviewTopics, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicIcon } from "@/features/interview/topic-icon";
import { TopicQuestions, TopicQuestionsView } from "@/features/interview/topic-questions";
import { isLocale, localePath } from "@/lib/i18n";

// Chủ đề / câu không có trong danh sách dựng sẵn: chờ bản render tĩnh xong rồi mới trả (thay vì gửi khung dự phòng 200 trước),
// nên notFound() thành HTTP 404 thật. Trang hoàn toàn tĩnh (dữ liệu "use cache"), lần sau phục vụ thẳng từ cache.
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getInterviewTopics(params.lang)).map((topic) => ({ topic: topic.id }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]">): Promise<Metadata> {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) return {};
  const topic = await getTopic(lang, id);
  return topic ? { title: `${topic.title}: ${interviewStrings(lang).hub.title}`, description: topic.description } : {};
}

// Phỏng vấn, tầng 2: một chủ đề. Đầu trang có icon, mô tả, số câu theo cấp độ; dưới là danh sách câu lọc được.
export default async function TopicPage({ params }: PageProps<"/[lang]/interview/[topic]">) {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) notFound();
  const topic = await getTopic(lang, id);
  if (!topic) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const levels = { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior };
  const items = topic.questions.map((question) => ({ ...question, href: questionHref(lang, topic.id, question.slug) }));
  const questionLabels = { filter: text.title, all: strings.reader.filterAll, fresh: text.filterNew, empty: text.empty, learned: text.topicStats.learned, levels };

  return (
    <PageBody className="max-w-[56rem]">
      <Link href={localePath(lang, "/interview/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {text.all}
      </Link>
      <header className="mt-3 border border-border bg-card">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6">
          <TopicIcon topic={topic.id} className="size-14 [&_svg]:size-7" />
          <div className="min-w-0 flex-1">
            <h1 className="text-title-sm sm:text-title text-foreground">{topic.title}</h1>
            <p className="mt-1.5 max-w-prose text-desc text-muted-foreground">{topic.description}</p>
          </div>
          {items[0] && (
            <Button asChild className="shrink-0 max-sm:w-full">
              <Link href={items[0].href}>
                {text.startTopic}
                <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
        <dl className="grid grid-cols-4 border-t border-border">
          {[
            { label: text.topicStats.questions, value: topic.questionCount },
            { label: levels.junior, value: topic.levels.junior },
            { label: levels.mid, value: topic.levels.mid },
            { label: levels.senior, value: topic.levels.senior },
          ].map((stat, index) => (
            <div key={stat.label} className={index ? "border-l border-border px-4 py-3 sm:px-6" : "px-4 py-3 sm:px-6"}>
              <dt className="text-meta font-medium text-muted-foreground">{stat.label}</dt>
              <dd className={index ? "mt-0.5 text-subhead font-bold text-foreground tabular-nums" : "mt-0.5 text-subhead font-bold text-primary tabular-nums"}>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </header>
      <Suspense fallback={<TopicQuestionsView items={items} labels={questionLabels} />}>
        <TopicQuestions items={items} labels={questionLabels} />
      </Suspense>
    </PageBody>
  );
}
