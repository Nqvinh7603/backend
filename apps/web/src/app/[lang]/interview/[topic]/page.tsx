import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LinkTabs } from "@/components/link-tabs";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { groupOfTopic, INTERVIEW_GROUPS, isInterviewGroupId } from "@/features/interview/groups";
import { getGroup, getInterviewTopics, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { GroupIcon } from "@/features/interview/topic-icon";
import { TopicQuestions, TopicQuestionsView } from "@/features/interview/topic-questions";
import { notebookForTopic, notebookHref } from "@/features/notebook/catalog";
import { notebookStrings } from "@/features/notebook/strings";
import { StudySteps } from "@/features/notebook/study-steps";
import { isLocale, localePath, type Locale } from "@/lib/i18n";

// Chủ đề / câu không có trong danh sách dựng sẵn: chờ bản render tĩnh xong rồi mới trả (thay vì gửi khung dự phòng 200 trước),
// nên notFound() thành HTTP 404 thật. Trang hoàn toàn tĩnh (dữ liệu "use cache"), lần sau phục vụ thẳng từ cache.
export const ensureStatic = "navigation";

// Một đoạn sau /interview/ là nhóm (groups.ts, vd. /interview/java/) hoặc chủ đề (vd. /interview/jvm/). Trang chủ đề là
// trang nhóm của nó với tab chủ đề đang chọn: URL chủ đề cũ, link trong bài, lộ trình và nút "về" của trình đọc vẫn đúng, không chuyển hướng.
export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return [...INTERVIEW_GROUPS.map((group) => ({ topic: group.id })), ...(await getInterviewTopics(params.lang)).map((topic) => ({ topic: topic.id }))];
}

async function resolve(lang: Locale, id: string) {
  const groupId = isInterviewGroupId(id) ? id : groupOfTopic(id)?.id;
  const group = groupId ? await getGroup(lang, groupId) : undefined;
  if (!group) return undefined;
  if (id === group.id) return { group, topic: undefined };
  const topic = await getTopic(lang, id);
  return topic && { group, topic };
}

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/[topic]">): Promise<Metadata> {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) return {};
  const page = await resolve(lang, id);
  if (!page) return {};
  const { title, description } = page.topic ?? page.group;
  return { title: `${title}: ${interviewStrings(lang).hub.title}`, description };
}

// Phỏng vấn, tầng 2: một nhóm. Đầu trang có icon, tên, mô tả, số câu theo cấp độ; tab chủ đề con (Tất cả + từng chủ đề, mỗi tab một URL);
// dưới là danh sách câu gom theo bộ câu (chủ đề con), lọc được theo cấp độ / chưa học. Khung neo trái, rộng tới 104rem như Bài tập.
export default async function GroupPage({ params }: PageProps<"/[lang]/interview/[topic]">) {
  const { lang, topic: id } = await params;
  if (!isLocale(lang)) notFound();
  const page = await resolve(lang, id);
  if (!page) notFound();
  const { group, topic } = page;
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const levels = { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior };
  const isMixed = !topic && group.topics.length > 1;
  const items = group.questions.filter((question) => !topic || question.topic === topic.id).map((question) => ({ ...question, href: questionHref(lang, question.topic, question.slug) }));
  // Mỗi chủ đề một khối bộ câu; trang nhóm "Tất cả" có nhiều chủ đề thì khối có tiêu đề + link mở chủ đề.
  const blocks = group.topics
    .filter((item) => !topic || item.id === topic.id)
    .map((item) => ({ topic: item.id, href: questionHref(lang, item.id), heading: isMixed ? item.title : undefined, subtopics: item.subtopics }));
  const counts = topic ? topic.levels : group.levels;
  const head = topic ?? group;
  // Sổ tay dạy nền cho chủ đề này (chỉ chủ site thấy dải ba bước cho tới khi ra mắt, features/notebook/study-steps.tsx).
  const notebook = topic ? notebookForTopic(topic.id) : undefined;
  const notebookText = notebookStrings(lang);
  const questionLabels = { filter: text.title, all: strings.reader.filterAll, fresh: text.filterNew, empty: text.empty, learned: text.topicStats.learned, openTopic: text.openTopic, questions: text.questionsLabel, allSets: text.allSets, openSet: text.openSet, prevSet: text.prevSet, nextSet: text.nextSet, setDone: text.setDone, setNumber: text.setNumber, setOf: text.setOf, railProgress: text.railProgress, upNext: text.upNext, setFinished: text.setFinished, goNextSet: text.goNextSet, practiceTitle: text.practiceTitle, practiceHint: text.practiceHint, review: { label: text.tabs.review, href: localePath(lang, "/interview/review/") }, mock: { label: text.tabs.mock, href: localePath(lang, "/interview/mock/") }, levels };

  return (
    <PageBody className="mx-0 max-w-[104rem]">
      <Link href={localePath(lang, "/interview/")} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {text.all}
      </Link>
      <header className="mt-3 border border-border bg-card">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:p-6">
          <GroupIcon group={group.id} className="size-14 [&_svg]:size-7" />
          <div className="min-w-0 flex-1">
            {topic && <p className="text-label text-muted-foreground">{group.title}</p>}
            <h1 className={topic ? "mt-1 text-title-sm text-foreground sm:text-title" : "text-title-sm text-foreground sm:text-title"}>{head.title}</h1>
            <p className="mt-1.5 max-w-prose text-desc text-muted-foreground">{head.description}</p>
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
            { label: text.topicStats.questions, value: items.length },
            { label: levels.junior, value: counts.junior },
            { label: levels.mid, value: counts.mid },
            { label: levels.senior, value: counts.senior },
          ].map((stat, index) => (
            <div key={stat.label} className={index ? "border-l border-border px-4 py-3 sm:px-6" : "px-4 py-3 sm:px-6"}>
              <dt className="text-meta font-medium text-muted-foreground">{stat.label}</dt>
              <dd className={index ? "mt-0.5 text-subhead font-bold text-foreground tabular-nums" : "mt-0.5 text-subhead font-bold text-primary tabular-nums"}>{stat.value}</dd>
            </div>
          ))}
        </dl>
      </header>
      {notebook && (
        <StudySteps
          labels={{ ...notebookText.steps, hint: notebookText.entryHint }}
          notebookHref={notebookHref(lang, notebook.notebook.id, notebook.page.id)}
          recallHref={notebookHref(lang, notebook.notebook.id, `${notebook.page.id}-recall`)}
          questionsHref={questionHref(lang, topic!.id)}
          current="questions"
        />
      )}
      {group.topics.length > 1 && (
        <LinkTabs
          className="mt-6"
          label={text.subTopics}
          scroll={false}
          tabs={[
            { href: questionHref(lang, group.id), label: text.groupAll, count: group.questionCount, isActive: !topic },
            ...group.topics.map((item) => ({ href: questionHref(lang, item.id), label: item.title, count: item.questionCount, isActive: item.id === topic?.id })),
          ]}
        />
      )}
      <Suspense fallback={<TopicQuestionsView items={items} blocks={blocks} labels={questionLabels} />}>
        <TopicQuestions items={items} blocks={blocks} labels={questionLabels} />
      </Suspense>
    </PageBody>
  );
}
