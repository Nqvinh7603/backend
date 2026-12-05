import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSlugs } from "@/features/posts/server/content";
import { isLocale } from "@/lib/i18n";
import { generateMetadata as postMetadata } from "../page";
import { PostView } from "../post-view";

// Bản phần đầu bài của bài Pro (features/posts/paywall.ts). proxy.ts viết lại ngầm URL bài /posts/<slug>/ sang đây cho khách
// và thành viên chưa được đọc đủ, nên thanh địa chỉ (và URL chuẩn cho máy tìm kiếm) vẫn là URL bài; gõ thẳng /teaser/ thì
// proxy đưa về URL bài. Bài free không có bản này (404).
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getSlugs(params.lang)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/posts/[slug]/teaser">): Promise<Metadata> {
  return postMetadata({ params } as PageProps<"/[lang]/posts/[slug]">);
}

export default async function PostTeaserPage({ params }: PageProps<"/[lang]/posts/[slug]/teaser">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <PostView lang={lang} slug={slug} mode="teaser" />;
}
