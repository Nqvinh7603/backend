"use client";

import { LinkTabs } from "@/components/link-tabs";
import { PageHeader } from "@/components/page-header";
import { useCurrentUser } from "@/features/auth/current-user";
import { localePath, type Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

export type InterviewTab = "topics" | "skim" | "quiz" | "review" | "mock" | "ai" | "duel";

// Các chế độ của Phỏng vấn (Chủ đề / Lướt nhanh / Trắc nghiệm / Ôn lại / Phỏng vấn thử), mỗi chế độ một URL.
// "Phỏng vấn với AI" và "Đấu nhanh" (12/12/2026) chỉ hiện với phiên mở được cờ aiInterview / quizDuel (/api/me); HTML tĩnh
// là bản không có hai tab đó.
// Lộ trình là trang riêng /roadmap/ (06/12/2026), không phải một tab ở đây.
export function InterviewTabs({ locale, active, className }: { locale: Locale; active: InterviewTab; className?: string }) {
  const text = interviewStrings(locale).hub;
  const { user } = useCurrentUser();
  const paths: Record<InterviewTab, string> = { topics: "/interview/", skim: "/interview/skim/", quiz: "/interview/quiz/", review: "/interview/review/", mock: "/interview/mock/", ai: "/interview/ai/", duel: "/interview/duel/" };
  const flagged: Partial<Record<InterviewTab, boolean | undefined>> = { ai: user?.features?.aiInterview, duel: user?.features?.quizDuel };
  const keys = (Object.keys(paths) as InterviewTab[]).filter((key) => !(key in flagged) || flagged[key] === true || active === key);
  return <LinkTabs className={className} label={text.title} tabs={keys.map((key) => ({ href: localePath(locale, paths[key]), label: text.tabs[key], isActive: key === active }))} />;
}

// Đầu chung của các chế độ Phỏng vấn: tên mục, một câu, các chế độ.
export function InterviewHeader({ locale, active, lead }: { locale: Locale; active: InterviewTab; lead?: string }) {
  const text = interviewStrings(locale).hub;
  return (
    <>
      <PageHeader title={text.title} lead={lead ?? text.lead} isHub />
      <InterviewTabs locale={locale} active={active} className="mt-6" />
    </>
  );
}
