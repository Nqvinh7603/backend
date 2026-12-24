import { ArrowLeft, ArrowRight, LockKeyhole } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BandPanel, BandRow, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { LinkTabs } from "@/components/link-tabs";
import { PageBody } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { artOfGroup, coverOfGroup } from "@/features/interview/group-cover";
import { groupOfTopic, INTERVIEW_GROUPS, isInterviewGroupId } from "@/features/interview/groups";
import { getGroup, getInterviewTopics, getTopic, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { techStyle } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { TopicQuestions, TopicQuestionsView } from "@/features/interview/topic-questions";
import { notebookForTopic, notebookHref } from "@/features/notebook/catalog";
import { notebookStrings } from "@/features/notebook/strings";
import { StudySteps } from "@/features/notebook/study-steps";
import { isLocale, localePath, type Locale } from "@/lib/i18n";
import "@/features/notebook/notebook.css";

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

// Phỏng vấn, tầng 2: một nhóm. Đầu trang là dải navy: tên, mô tả, số câu theo cấp độ, 6 câu đầu; tab chủ đề con (Tất cả + từng chủ đề, mỗi tab một URL);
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
  const art = artOfGroup(group.id);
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
      {/* Đầu trang là đúng ô chủ đề vừa bấm ở trang Phỏng vấn, mở lớn: cùng nền, cùng logo (24/12/2026). Dưới tên: 4 con số (câu,
          Junior, Mid, Senior), nút bắt đầu; bên phải là 6 câu đầu theo thứ tự học (câu Pro có khoá). */}
      <HubBand
        labelledBy="topic-title"
        data-nb-book={coverOfGroup(group.id)}
        style={techStyle(art)}
        className="topic-head mt-3 rounded-3xl border border-border"
        panel={
          items.length > 0 && (
            <BandPanel tab={head.title} label={text.questionCount(items.length)}>
              <ul>
                {items.slice(0, 6).map((item) => (
                  <BandRow key={item.href} href={item.href} lead={item.access === "free" ? <span className="size-1.5 rounded-full bg-success" /> : <LockKeyhole className="size-3.5 text-(--pro-ink)" aria-hidden="true" />} meta={levels[item.level]}>
                    {item.title.replaceAll("`", "")}
                  </BandRow>
                ))}
              </ul>
            </BandPanel>
          )
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {topic && <p className="mb-1 text-meta text-muted-foreground">{group.title}</p>}
            <BandTitle id="topic-title" title={head.title} lead={head.description} />
          </div>
          <TopicArt art={art} className="-mt-1 w-20 shrink-0 @min-[40rem]:w-28" />
        </div>
        <BandStats className="grid-cols-4">
          <BandStat label={text.topicStats.questions}>{items.length}</BandStat>
          <BandStat label={levels.junior}>{counts.junior}</BandStat>
          <BandStat label={levels.mid}>{counts.mid}</BandStat>
          <BandStat label={levels.senior}>{counts.senior}</BandStat>
        </BandStats>
        {items[0] && (
          <div className="mt-6">
            <Button asChild className="press max-sm:w-full">
              <Link href={items[0].href}>
                {text.startTopic}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </HubBand>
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
