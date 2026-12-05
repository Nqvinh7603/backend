import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { postOgImage } from "@/features/posts/cover-src";
import { getPost, getSlugs } from "@/features/posts/server/content";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { absoluteUrl, pageMetadata } from "@/lib/seo";
import { PostView } from "./post-view";

// Slug không có trong danh sách dựng sẵn: chờ bản render xong rồi mới trả, để notFound() thành HTTP 404 thật
// (không gửi khung dự phòng 200 trước).
export const ensureStatic = "navigation";

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  if (!isLocale(params.lang)) return [];
  return (await getSlugs(params.lang)).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/[lang]/posts/[slug]">): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const post = await getPost(lang, slug);
  if (!post) return {};
  // Thẻ OG/Twitter để link chia sẻ hiện ảnh bìa PNG 1200×630, tiêu đề, mô tả; og:type article kèm ngày và tác giả.
  return pageMetadata({
    locale: lang,
    path: `/posts/${slug}/`,
    title: post.title,
    description: post.description,
    siteName: getStrings(lang).siteTitle,
    image: { url: postOgImage(lang, slug), alt: post.title },
    article: { publishedTime: post.date, modifiedTime: post.updated ?? post.date, authors: [absoluteUrl(localePath(lang, "/about/"))], tags: post.tags },
  });
}

export default async function PostPage({ params }: PageProps<"/[lang]/posts/[slug]">) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  return <PostView lang={lang} slug={slug} mode="full" />;
}
