import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageStage, StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { HubNext } from "@/features/interview/hub-parts";
import { HubLinks } from "@/features/interview/hub-links";
import { InterviewTabs } from "@/features/interview/interview-header";
import { questionTotal } from "@/features/interview/deck";
import { freeQuestionCount, getGroupSummaries, getQuestionDeck, questionHref } from "@/features/interview/server/catalog";
import { interviewStrings } from "@/features/interview/strings";
import { TopicGrid, TopicGridView, TopicSearch, TopicSearchView } from "@/features/interview/topic-grid";
import { TryCard } from "@/features/interview/try-card";
import { getTryQuestions } from "@/features/interview/server/try-questions";
import { getQuickTest } from "@/features/level-test/server/quick";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).hub.title, description: interviewStrings(lang).hub.lead } : {};
}

// Phỏng vấn, tầng 1 (23/12/2026, chủ dự án: "khó dùng hơn javabuilder"): việc chính là chọn chủ đề, nên tám ô chủ đề nằm ngay màn đầu.
// Đầu trang: tên, một câu có số thật, ô tìm và thẻ câu tiếp theo. Dưới lưới: bốn cách ôn (kiểm tra trình độ, lộ trình, theo JD, theo dự án), rồi câu trắc nghiệm trả lời được ngay.
// Vài chủ đề đầu của nhóm, vừa hai dòng trên ô: lấy trọn tên, không cắt giữa chừng bằng "…".
function shortNote(titles: string[]) {
  let note = titles[0] ?? "";
  for (const title of titles.slice(1)) {
    if (`${note}, ${title}`.length > 42) break;
    note = `${note}, ${title}`;
  }
  return note;
}

// Nhóm chỉ có vài câu hay gặp (DevOps) thì ghi tổng số câu: con số nhỏ làm người học tưởng nhóm gần như trống.
const hasCore = (group: { coreCount: number }) => group.coreCount >= 10;

export default async function InterviewPage({ params }: PageProps<"/[lang]/interview">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = interviewStrings(lang);
  const text = strings.hub;
  const [groups, deck, quickTest] = await Promise.all([getGroupSummaries(lang), getQuestionDeck(lang), getQuickTest(lang)]);
  const tryQuestions = await getTryQuestions(lang, quickTest?.map((question) => question.slug) ?? []);
  const total = questionTotal(deck);
  const free = freeQuestionCount(deck);
  // Câu miễn phí đầu tiên theo thứ tự học, Junior trước.
  const rank = { junior: 0, mid: 1, senior: 2 } as const;
  const first = deck.filter((card) => card.access === "free").sort((a, b) => rank[a.level] - rank[b.level])[0];
  const topics = groups.map(({ topics: members, ...group }) => ({ ...group, questionCount: hasCore(group) ? group.coreCount : group.questionCount, unit: hasCore(group) ? text.coreUnit : undefined, note: shortNote((members.length > 1 ? members : (members[0]?.subtopics ?? [])).map((topic) => topic.title)), keywords: members.flatMap((topic) => [topic.title, ...(topic.subtopics ?? []).map((sub) => sub.title)]).join(" "), href: questionHref(lang, group.id) }));

  const gridProps = {
    locale: lang,
    topics,
    labels: { clear: text.clearSearch, results: text.results, questions: text.questionsLabel, noTopic: text.noTopic, matching: text.matchingQuestions, learned: text.topicStats.learned, levels: { junior: strings.levels.junior, mid: strings.levels.mid, senior: strings.levels.senior } },
  };

  const searchLabels = { search: text.search, clear: text.clearSearch };

  return (
    <StagePage>
      <PageStage labelledBy="interview-title" className="hub-stage" aside={<HubNext locale={lang} practiceTotal={questionTotal(deck.filter((card) => !card.extended))} first={first && { title: first.title, href: first.href }} />}>
        <StageTitle id="interview-title" title={text.title} lead={text.intro(total, groups.length, free)} />
        <Suspense fallback={<TopicSearchView labels={searchLabels} />}>
          <TopicSearch labels={searchLabels} />
        </Suspense>
      </PageStage>
      <StageBody className="hub-body">
        <InterviewTabs locale={lang} active="topics" />
        <Suspense fallback={<TopicGridView {...gridProps} />}>
          <TopicGrid {...gridProps} />
        </Suspense>
        <HubLinks locale={lang} className="mt-12" />
        {tryQuestions.length > 0 && (
          <>
            <h2 className="mt-12 text-title-sm font-semibold text-balance text-foreground">{text.tryCard.label}</h2>
            <TryCard locale={lang} questions={tryQuestions} />
          </>
        )}
      </StageBody>
    </StagePage>
  );
}
