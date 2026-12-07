import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { ContributionForm } from "@/features/contribute/contribution-form";
import { contributeStrings } from "@/features/contribute/strings";
import { getInterviewTopics } from "@/features/interview/server/catalog";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/contributions/new">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: contributeStrings(lang).formTitle, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Form gửi đóng góp của chương trình đóng góp; danh sách chủ đề lấy từ bộ câu hỏi.
export default async function NewContributionPage({ params }: PageProps<"/[lang]/me/contributions/new">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = contributeStrings(lang);
  const topics = await getInterviewTopics(lang);
  return (
    <PageBody className="max-w-[48rem]">
      <PageHeader title={text.formTitle} lead={text.formLead} />
      <div className="mt-8">
        <ContributionForm locale={lang} topics={topics} levels={getStrings(lang).levels} />
      </div>
    </PageBody>
  );
}
