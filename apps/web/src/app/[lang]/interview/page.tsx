import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { HubStatus, StartPaths } from "@/features/interview/hub-parts";
import { InterviewHeader } from "@/features/interview/interview-header";
import { getGroupSummaries, getQuestionDeck, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid, TopicGridView } from "@/features/interview/topic-grid";
import { GroupIcon } from "@/features/interview/topic-icon";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1 (01/12/2026, chủ dự án: "dễ tiếp cận user"): đầu trang chung như các tab khác (tên, một câu, các chế độ),
// rồi dòng cho khách / dải "Học tiếp", ba lối vào (đọc theo chủ đề, lướt nhanh, trắc nghiệm), cuối cùng lưới bảy thẻ nhóm
// (groups.ts) có ô tìm. Không hero căn giữa kiểu trang bán hàng.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const [groups, deck] = await Promise.all([getGroupSummaries(lang), getQuestionDeck(lang)]);
  const total = deck.length;
  const free = deck.filter((card) => card.access === "free").length;
  const topics = groups.map(({ topics: members, ...group }) => ({ ...group, parts: members.length > 1 ? members.map((topic) => topic.title) : (members[0]?.subtopics ?? []).map((sub) => sub.title), keywords: members.map((topic) => topic.title).join(" "), href: questionHref(lang, group.id) }));
  const icons = Object.fromEntries(groups.map((group) => [group.id, <GroupIcon key={group.id} group={group.id} />]));
  const resume = deck.map(({ id, title, href, access }) => ({ id, title, href, access }));

  const gridProps = {
    locale: lang,
    topics,
    icons,
    title: text.groupsTitle,
    labels: { search: text.search, clear: text.clearSearch, results: text.results, questions: text.questionsLabel, details: text.details, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } },
  };

  return (
    <PageBody className="max-w-[1180px]">
      <InterviewHeader locale={lang} active="topics" lead={text.intro(total, groups.length)} />
      <HubStatus locale={lang} questions={resume} free={free} total={total} />
      <StartPaths locale={lang} />
      <Suspense fallback={<TopicGridView {...gridProps} />}>
        <TopicGrid {...gridProps} />
      </Suspense>
    </PageBody>
  );
}
