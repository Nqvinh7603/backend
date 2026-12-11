import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { getInterviewTopics } from "@/features/interview/server/catalog";
import { formatVnd, notebookForTopic } from "@/features/notebook/catalog";
import { PlanScreen, type PageInfo } from "@/features/plan/plan-screen";
import type { NotebookPageRef } from "@/features/plan/plan";
import { planStrings } from "@/features/plan/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/plan">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: planStrings(lang).title, description: planStrings(lang).metaDescription, robots: { index: false, follow: false } } : {};
}

// Dưới /me nên đã cần đăng nhập (proxy.ts). Chủ đề Phỏng vấn (chọn tập trung) và trang sổ tay của từng chủ đề đọc ở
// server rồi đưa xuống màn hình; lộ trình, tiến độ và quyền mở (Pro, sổ đã mua) do API trả.
export default async function PlanPage({ params }: PageProps<"/[lang]/me/plan">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = planStrings(lang);
  const topics = await getInterviewTopics(lang);
  const notebookPages: NotebookPageRef[] = [];
  const pageInfo: Record<string, PageInfo> = {};
  for (const topic of topics) {
    const match = notebookForTopic(topic.id);
    if (!match) continue;
    notebookPages.push({ topic: topic.id, notebook: match.notebook.id, page: match.page.id });
    pageInfo[`${match.notebook.id}/${match.page.id}`] = { notebook: match.notebook.title[lang], page: match.page.title[lang], priceLabel: formatVnd(match.notebook.priceVnd, lang) };
  }
  return (
    <PageBody className="max-w-[56rem]">
      <PageHeader title={text.title} lead={text.lead} />
      <div className="mt-8">
        <PlanScreen locale={lang} topics={topics} notebookPages={notebookPages} pageInfo={pageInfo} />
      </div>
    </PageBody>
  );
}
