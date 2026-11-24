import { LinkTabs } from "@/components/link-tabs";
import { PageHeader } from "@/components/page-header";
import { localePath, type Locale } from "@/lib/i18n";
import { interviewStrings } from "./strings";

export type InterviewTab = "topics" | "review" | "mock";

// Đầu chung của Phỏng vấn: tên mục, một câu, ba chế độ (Chủ đề / Ôn lại / Phỏng vấn thử), mỗi chế độ một URL.
export function InterviewHeader({ locale, active, lead }: { locale: Locale; active: InterviewTab; lead?: string }) {
  const text = interviewStrings(locale).hub;
  const paths: Record<InterviewTab, string> = { topics: "/interview/", review: "/interview/review/", mock: "/interview/mock/" };
  return (
    <>
      <PageHeader title={text.title} lead={lead ?? text.lead} />
      <LinkTabs
        className="mt-6"
        label={text.title}
        tabs={(Object.keys(paths) as InterviewTab[]).map((key) => ({ href: localePath(locale, paths[key]), label: text.tabs[key], isActive: key === active }))}
      />
    </>
  );
}
