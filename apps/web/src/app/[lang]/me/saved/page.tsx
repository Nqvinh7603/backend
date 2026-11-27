import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/page-header";
import { SavedList, SavedSkeleton } from "@/features/me/saved-list";
import { meStrings } from "@/features/me/strings";
import { getPosts } from "@/features/posts/server/content";
import { getStrings, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: PageProps<"/[lang]/me/saved">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.saved } : {};
}

// Đã lưu: chỉ gửi xuống slug → tiêu đề bài; tiêu đề câu hỏi tải từ /me/saved/questions khi có câu đã lưu.
export default async function SavedPage({ params }: PageProps<"/[lang]/me/saved">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const postTitles = Object.fromEntries((await getPosts(lang)).map((post) => [post.slug, post.title]));
  return (
    <PageBody className="max-w-[44rem]">
      <PageHeader title={getStrings(lang).web.menu.saved} lead={meStrings(lang).saved.lead} />
      <Suspense fallback={<SavedSkeleton />}>
        <SavedList locale={lang} postTitles={postTitles} />
      </Suspense>
    </PageBody>
  );
}
