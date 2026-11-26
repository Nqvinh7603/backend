import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { InterviewHeader } from "@/features/interview/interview-header";
import { interviewStrings } from "@/features/interview/strings";
import { ProLockPanel } from "@/features/pro/lock-panel";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/interview/mock/locked">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: interviewStrings(lang).title, robots: { index: false, follow: false } } : {};
}

// Phỏng vấn thử cho người chưa có Pro: proxy.ts viết lại ngầm /interview/mock/ sang đây (cùng URL).
export default async function MockLockedPage({ params }: PageProps<"/[lang]/interview/mock/locked">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody className="max-w-[60rem]">
      <InterviewHeader locale={lang} active="mock" lead={interviewStrings(lang).body} />
      <div className="mt-6 max-w-[44rem]">
        <ProLockPanel locale={lang} variant="mock" />
      </div>
    </PageBody>
  );
}
