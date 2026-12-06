import { LinkTabs } from "@/components/link-tabs";
import { PageHeader } from "@/components/page-header";
import { localePath, type Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

export type InterviewTab = "topics" | "skim" | "quiz" | "review" | "mock";

// Năm chế độ của Phỏng vấn (Chủ đề / Lướt nhanh / Trắc nghiệm / Ôn lại / Phỏng vấn thử), mỗi chế độ một URL.
// Lộ trình là trang riêng /roadmap/ (06/12/2026), không phải một tab ở đây.
export function InterviewTabs({ locale, active, className }: { locale: Locale; active: InterviewTab; className?: string }) {
  const text = interviewStrings(locale).hub;
  const paths: Record<InterviewTab, string> = { topics: "/interview/", skim: "/interview/skim/", quiz: "/interview/quiz/", review: "/interview/review/", mock: "/interview/mock/" };
  return (
    <LinkTabs
      className={className}
      label={text.title}
      tabs={(Object.keys(paths) as InterviewTab[]).map((key) => ({ href: localePath(locale, paths[key]), label: text.tabs[key], isActive: key === active }))}
    />
  );
}

// Đầu chung của Chủ đề, Lướt nhanh, Trắc nghiệm, Ôn lại và Phỏng vấn thử: tên mục, một câu, các chế độ.
export function InterviewHeader({ locale, active, lead }: { locale: Locale; active: InterviewTab; lead?: string }) {
  const text = interviewStrings(locale).hub;
  return (
    <>
      <PageHeader title={text.title} lead={lead ?? text.lead} isHub />
      <InterviewTabs locale={locale} active={active} className="mt-6" />
    </>
  );
}
