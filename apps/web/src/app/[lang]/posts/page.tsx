import type { Metadata } from "next";
import { pageAlternates } from "@/lib/seo";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { LibraryPost } from "@/features/library/filters";
import { LibraryBrowser, LibraryView, type LibraryOptions } from "@/features/library/library-browser";
import { libraryStrings } from "@/features/library/strings";
import { PageBody, PageHeader } from "@/components/page-header";
import { PostRow } from "@/features/posts/components/post-card";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
import { getPosts } from "@/features/posts/server/content";
import { getStrings, isLocale } from "@/lib/i18n";
import { AREAS, areaNames } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/posts">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.posts, description: libraryStrings(lang).body, alternates: pageAlternates(lang, "/posts/") } : {};
}

// Thư viện (phương án A): tìm trước, kết quả là dòng ngang có ảnh bìa nhỏ. Trang tĩnh: dòng dựng sẵn trên server, bộ lọc chạy ở trình duyệt theo query string.
export default async function LibraryPage({ params }: PageProps<"/[lang]/posts">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const all = await getPosts(lang);
  const posts: LibraryPost[] = all.map(({ slug, title, description, tags, area, level, minutes, date }) => ({ slug, title, description, tags, area, level, minutes, date }));
  const cards = Object.fromEntries(all.map((post) => [post.slug, <PostRow key={post.slug} post={post} locale={lang} />]));
  const options: LibraryOptions = {
    areas: AREAS.map((area) => ({ value: area, label: areaNames[area][lang], count: posts.filter((post) => post.area === area).length })).filter((item) => item.count > 0),
    levels: (["junior", "mid", "senior"] as const).map((level) => ({ value: level, label: strings.levels[level], count: posts.filter((post) => post.level === level).length })),
  };
  const props = { locale: lang, posts, cards, options };

  return (
    <PageBody>
      <PageHeader title={strings.web.menu.posts} lead={libraryStrings(lang).body} />
      <PostsTabs locale={lang} active="library" />
      <Suspense fallback={<LibraryView {...props} />}>
        <LibraryBrowser {...props} />
      </Suspense>
    </PageBody>
  );
}
