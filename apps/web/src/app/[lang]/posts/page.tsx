import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { LibraryPost } from "@/features/library/filters";
import { LibraryBrowser, LibraryView, type LibraryOptions } from "@/features/library/library-browser";
import { LibraryHero } from "@/features/library/library-hero";
import { libraryStrings } from "@/features/library/strings";
import { PageBody } from "@/components/page-header";
import { PostCard } from "@/features/posts/components/post-card";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
import { postCoverSrc } from "@/features/posts/cover-src";
import { featuredFirst } from "@/features/content/status";
import { getPosts } from "@/features/posts/server/content";
import { stages } from "@/features/roadmap/stages";
import { getStrings, isLocale } from "@/lib/i18n";
import { AREAS, areaNames } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/posts">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const strings = getStrings(lang);
  // Bộ lọc và trang (?q=, ?tag=, ?page=) chạy ở trình duyệt trên cùng một HTML, nên canonical luôn là /posts/.
  return pageMetadata({ locale: lang, path: "/posts/", title: strings.web.menu.posts, description: libraryStrings(lang).lead, siteName: strings.siteTitle });
}

// Thư viện: đầu trang có ảnh bìa và số liệu, thanh lọc gọn, lưới card 3/2/1 cột. Trang tĩnh: card dựng sẵn trên server,
// bộ lọc chạy ở trình duyệt theo query string.
export default async function LibraryPage({ params }: PageProps<"/[lang]/posts">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const all = featuredFirst(await getPosts(lang));
  const posts: LibraryPost[] = all.map(({ slug, title, description, tags, area, level, minutes, date, featured }) => ({ slug, title, description, tags, area, level, minutes, date, featured }));
  // Sáu card đầu (hai hàng trên desktop) tải ngay; còn lại tải lười.
  const cards = Object.fromEntries(all.map((post, index) => [post.slug, <PostCard key={post.slug} post={post} locale={lang} priority={index < 3} />]));
  const options: LibraryOptions = {
    areas: AREAS.map((area) => ({ value: area, label: areaNames[area][lang], count: posts.filter((post) => post.area === area).length })).filter((item) => item.count > 0),
    levels: (["junior", "mid", "senior"] as const).map((level) => ({ value: level, label: strings.levels[level], count: posts.filter((post) => post.level === level).length })),
  };
  const props = { locale: lang, posts, cards, options };
  const topics = stages.flatMap((stage) => stage.nodes).filter((node) => node.posts.length > 0).length;
  const hours = Math.round(all.reduce((sum, post) => sum + post.minutes, 0) / 60);

  return (
    <PageBody>
      <LibraryHero locale={lang} title={strings.web.menu.posts} covers={all.slice(0, 3).map((post) => postCoverSrc(lang, post.slug))} posts={all.length} topics={topics} hours={hours} />
      <PostsTabs locale={lang} active="library" />
      <Suspense fallback={<LibraryView {...props} />}>
        <LibraryBrowser {...props} />
      </Suspense>
    </PageBody>
  );
}
