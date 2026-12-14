import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody } from "@/components/page-header";
import { InterviewBand, type StarterQuestion } from "@/features/interview/hub-parts";
import { InterviewTabs } from "@/features/interview/interview-header";
import { questionTotal } from "@/features/interview/deck";
import { getGroupSummaries, getQuestionDeck, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid, TopicGridView } from "@/features/interview/topic-grid";
import { groupVisual } from "@/features/interview/group-visual";
import { GroupChip } from "@/features/interview/topic-icon";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1: dải navy (tên, một câu, số thật, câu tiếp theo, khung câu miễn phí / đang dở; 14/12/2026, cùng ngôn ngữ
// trang Bài tập), hàng chế độ, rồi lưới bảy thẻ nhóm (groups.ts) có ô tìm: thẻ gọn có màu chặng (icon, thanh cấp độ).
export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const [groups, deck] = await Promise.all([getGroupSummaries(lang), getQuestionDeck(lang)]);
  const total = questionTotal(deck);
  const free = deck.filter((card) => card.access === "free").length;
  // Dải đầu trang: câu đầu là "câu miễn phí đầu tiên", 6 câu sau vào khung bên phải; câu miễn phí theo thứ tự học, Junior trước (thứ tự ổn định trong từng cấp), mỗi câu một lần.
  const rank = { junior: 0, mid: 1, senior: 2 } as const;
  const seen = new Set<string>();
  const starters: StarterQuestion[] = deck
    .filter((card) => card.access === "free" && !seen.has(card.id) && seen.add(card.id))
    .map((card, index) => ({ card, index }))
    .sort((a, b) => rank[a.card.level] - rank[b.card.level] || a.index - b.index)
    .slice(0, 7)
    .map(({ card }) => ({ title: card.title, href: card.href, level: card.level }));
  const topicTotal = groups.reduce((sum, group) => sum + group.topics.length, 0);
  const topics = groups.map(({ topics: members, ...group }) => ({ ...group, keywords: members.flatMap((topic) => [topic.title, ...(topic.subtopics ?? []).map((sub) => sub.title)]).join(" "), href: questionHref(lang, group.id), color: groupVisual(group.id).color, topicLabel: text.topicCount(members.length) }));
  const covers = Object.fromEntries(groups.map((group) => [group.id, <GroupChip key={group.id} group={group.id} />]));

  const gridProps = {
    locale: lang,
    topics,
    covers,
    title: text.groupsTitle(groups.length),
    labels: { search: text.search, clear: text.clearSearch, results: text.results, questions: text.questionsLabel, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } },
  };

  return (
    <PageBody>
      <InterviewBand locale={lang} title={text.title} lead={text.intro(total, groups.length)} free={free} total={total} topics={topicTotal} starters={starters} levels={strings.levels} />
      <InterviewTabs locale={lang} active="topics" className="mt-6" />
      <Suspense fallback={<TopicGridView {...gridProps} />}>
        <TopicGrid {...gridProps} />
      </Suspense>
    </PageBody>
  );
}
