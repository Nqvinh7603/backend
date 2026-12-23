import { featuredFirst } from "@/features/content/status";
import { postCardData } from "@/features/posts/components/post-card";
import { getPosts } from "@/features/posts/server/content";
import { postLook } from "@/features/posts/post-look";
import type { Locale } from "@/lib/i18n";
import type { LibraryPost } from "../filters";

// Mọi bài của Thư viện, đủ để lọc và vẽ card: trang /posts/ lấy 24 bài đầu, JSON /search/library/ trả cả danh sách.
export async function libraryPosts(locale: Locale): Promise<LibraryPost[]> {
  return featuredFirst(await getPosts(locale)).map((post) => {
    const card = postCardData(post, locale);
    return { ...card, look: postLook(post, card.stage?.id), area: post.area, date: post.date, ...(post.featured ? { featured: true } : {}) };
  });
}
