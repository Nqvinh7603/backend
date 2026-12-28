import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SavedList, SavedSkeleton } from "@/features/me/saved-list";
import { postLook } from "@/features/posts/post-look";
import { getPosts } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/saved">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.saved } : {};
}

// Đã lưu: chỉ gửi xuống slug → tiêu đề và hình của bài; tiêu đề câu hỏi tải từ /me/saved/questions khi có câu đã lưu.
export default async function SavedPage({ params }: PageProps<"/[lang]/me/saved">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const posts = Object.fromEntries((await getPosts(lang)).map((post) => [post.slug, { title: post.title, look: postLook(post, stageOfPost(post.slug)?.id) }]));
  return (
    <Suspense fallback={<SavedSkeleton locale={lang} />}>
      <SavedList locale={lang} posts={posts} />
    </Suspense>
  );
}
