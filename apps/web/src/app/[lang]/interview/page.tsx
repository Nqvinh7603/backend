import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { HubStatus } from "@/features/interview/hub-parts";
import { InterviewHeader } from "@/features/interview/interview-header";
import { questionTotal } from "@/features/interview/deck";
import { getGroupSummaries, getQuestionDeck, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid, TopicGridView } from "@/features/interview/topic-grid";
import { GroupCover } from "@/features/interview/topic-icon";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1 (01/12/2026, chủ dự án: "dễ tiếp cận user"): đầu trang chung như các tab khác (tên, một câu, các chế độ),
// rồi một dòng cho khách / dải "Học tiếp", cuối cùng lưới bảy thẻ nhóm (groups.ts) có ô tìm: thẻ có bìa màu chặng + logo
// (phương án A "bớt chữ, thêm hình", 06/12/2026). Không hero căn giữa kiểu trang bán hàng.
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const [groups, deck] = await Promise.all([getGroupSummaries(lang), getQuestionDeck(lang)]);
  const total = questionTotal(deck);
  const free = deck.filter((card) => card.access === "free").length;
  const topics = groups.map(({ topics: members, ...group }) => ({ ...group, keywords: members.flatMap((topic) => [topic.title, ...(topic.subtopics ?? []).map((sub) => sub.title)]).join(" "), href: questionHref(lang, group.id) }));
  const covers = Object.fromEntries(groups.map((group) => [group.id, <GroupCover key={group.id} group={group.id} label={text.topicCount(group.topics.length)} />]));

  const gridProps = {
    locale: lang,
    topics,
    covers,
    title: text.groupsTitle(groups.length),
    labels: { search: text.search, clear: text.clearSearch, results: text.results, questions: text.questionsLabel, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } },
  };

  return (
    <PageBody>
      <InterviewHeader locale={lang} active="topics" lead={text.intro(total, groups.length)} />
      <HubStatus locale={lang} free={free} total={total} />
      <Suspense fallback={<TopicGridView {...gridProps} />}>
        <TopicGrid {...gridProps} />
      </Suspense>
    </PageBody>
  );
}
