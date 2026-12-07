import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody } from "@/components/page-header";
import { detectFile, mergeResults } from "@/features/projects/detect";
import { cardPath } from "@/features/projects/share-card";
import { TryProjectPage } from "@/features/projects/try-page";
import { TRY_PATH, TRY_SAMPLE, tryStrings } from "@/features/projects/try-strings";
import { getStrings, isLocale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Ảnh chia sẻ của trang: ảnh stack của file mẫu (Spring Boot, Redis, Kafka), cùng mẫu với ảnh người dùng tự chia sẻ.
const SAMPLE_STACK = mergeResults(TRY_SAMPLE.files.map((file) => detectFile(file.text, file.name))).map((tech) => tech.id);

export async function generateMetadata({ params }: PageProps<"/[lang]/projects/try">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = tryStrings(lang);
  return pageMetadata({ locale: lang, path: TRY_PATH, title: t.metaTitle, description: t.metaDescription, siteName: getStrings(lang).siteTitle, image: { url: cardPath(lang, "wide", SAMPLE_STACK), alt: t.metaTitle } });
}

// Bản thử Hồ sơ dự án cho khách (công khai, có trong sitemap, HTML tĩnh để CDN giữ): mọi thứ chạy ở trình duyệt.
export default async function TryProjectRoute({ params }: PageProps<"/[lang]/projects/try">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <PageBody>
      <TryProjectPage locale={lang} />
    </PageBody>
  );
}
