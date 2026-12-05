import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/page-header";
import { totalResources } from "@/features/resources/data";
import { ResourceCatalog } from "@/features/resources/resource-catalog";
import { resourceStrings } from "@/features/resources/strings";
import { isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/resources">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const text = resourceStrings(lang);
  return { title: text.title, description: text.description };
}

// Kho tài nguyên: công khai (lập chỉ mục), khách thấy vài mục đầu mỗi bước, thành viên thấy đủ (resource-catalog.tsx).
export default async function ResourcesPage({ params }: PageProps<"/[lang]/resources">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const text = resourceStrings(lang);
  return (
    <PageBody>
      <PageHeader title={text.title} lead={text.lead}>
        <p className="mt-3 text-meta text-muted-foreground tabular-nums">{text.count(totalResources)}</p>
      </PageHeader>
      <ResourceCatalog locale={lang} />
    </PageBody>
  );
}
