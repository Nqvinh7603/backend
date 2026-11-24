import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { LibraryPost } from "@/features/library/filters";
import { LibraryBrowser, LibraryView, type LibraryOptions } from "@/features/library/library-browser";
import { libraryStrings } from "@/features/library/strings";
import { PostCard } from "@/features/posts/components/post-card";
import { getPosts } from "@/features/posts/server/content";
import { getStrings, isLocale } from "@/lib/i18n";
import { AREAS, areaNames } from "@shared/lib/taxonomy";

export async function generateMetadata({ params }: PageProps<"/[lang]/posts">): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: getStrings(lang).web.menu.library, description: libraryStrings(lang).body } : {};
}

// Trang tĩnh: card dựng sẵn trên server, bộ lọc chạy ở trình duyệt theo query string.
export default async function LibraryPage({ params }: PageProps<"/[lang]/posts">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const strings = getStrings(lang);
  const all = await getPosts(lang);
  const posts: LibraryPost[] = all.map(({ slug, title, description, tags, area, level, minutes, date }) => ({ slug, title, description, tags, area, level, minutes, date }));
  const cards = Object.fromEntries(all.map((post) => [post.slug, <PostCard key={post.slug} post={post} locale={lang} />]));
  const options: LibraryOptions = {
    areas: AREAS.map((area) => ({ value: area, label: areaNames[area][lang], count: posts.filter((post) => post.area === area).length })).filter((item) => item.count > 0),
    levels: (["junior", "mid", "senior"] as const).map((level) => ({ value: level, label: strings.levels[level], count: posts.filter((post) => post.level === level).length })),
  };
  const props = { locale: lang, posts, cards, options };

  return (
    <div className="px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
      <div className="max-w-[1600px]">
        <h1 className="text-2xl font-extrabold text-foreground sm:text-[30px] sm:leading-9">{strings.web.menu.library}</h1>
        <p className="mt-2 max-w-2xl text-base leading-[26px] text-muted-foreground">{libraryStrings(lang).body}</p>
        <Suspense fallback={<LibraryView {...props} />}>
          <LibraryBrowser {...props} />
        </Suspense>
      </div>
    </div>
  );
}
