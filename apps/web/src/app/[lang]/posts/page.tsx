import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { emptyFilters, libraryResults, popularTags, stageCounts } from "@/features/library/filters";
import { libraryPosts } from "@/features/library/server/posts";
import { LibraryBrowser, LibraryView, type LibraryOptions } from "@/features/library/library-browser";
import { libraryStrings } from "@/features/library/strings";
import { PageBody } from "@/components/page-header";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
import { stages } from "@/features/roadmap/stages";
import { getStrings, isLocale, localePath } from "@/lib/i18n";
import { AREAS, areaNames } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/posts">): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const strings = getStrings(lang);
  // Bộ lọc và trang (?q=, ?tag=, ?page=) chạy ở trình duyệt trên cùng một HTML, nên canonical luôn là /posts/.
  return pageMetadata({ locale: lang, path: "/posts/", title: strings.web.menu.posts, description: libraryStrings(lang).lead, siteName: strings.siteTitle });
}

// Thư viện (phương án A "bớt chữ, thêm hình", 06/12/2026): đầu trang gọn có ô tìm, chip chặng, một bài nổi bật + hai bài phụ,
// lưới 4 cột. Trang tĩnh: card trang đầu dựng sẵn trên server, bộ lọc chạy ở trình duyệt theo query string.
export default async function LibraryPage({ params }: PageProps<"/[lang]/posts">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const all = await libraryPosts(lang);
  // Chỉ trang đầu (24 bài, thứ tự mặc định) đi kèm trang; cả danh sách là JSON tĩnh /search/library/, tải ngay sau khi trang
  // chạy (lọc, tìm, sang trang). Trước đây 180+ card dựng sẵn đi trong RSC, trang ~940 KB.
  const first = libraryResults(all, all.length, emptyFilters).items;
  const options: LibraryOptions = {
    stages: stageCounts(all, stages.map((stage) => stage.id)),
    areas: AREAS.map((area) => ({ value: area, label: areaNames[area][lang], count: all.filter((post) => post.area === area).length })).filter((item) => item.count > 0),
    levels: (["junior", "mid", "senior"] as const).map((level) => ({ value: level, label: strings.levels[level], count: all.filter((post) => post.level === level).length })),
    tags: popularTags(all),
  };
  const topics = stages.flatMap((stage) => stage.nodes).filter((node) => node.posts.length > 0).length;
  const hours = Math.round(all.reduce((sum, post) => sum + post.minutes, 0) / 60);
  const props = {
    locale: lang,
    posts: first,
    total: all.length,
    indexUrl: localePath(lang, "/search/library/"),
    levelLabels: strings.levels,
    options,
    title: strings.web.menu.posts,
    stats: libraryStrings(lang).statsLine(all.length, topics, hours),
    tabs: <PostsTabs locale={lang} active="library" />,
  };

  return (
    <PageBody className="mx-0">
      <Suspense fallback={<LibraryView {...props} />}>
        <LibraryBrowser {...props} />
      </Suspense>
    </PageBody>
  );
}
