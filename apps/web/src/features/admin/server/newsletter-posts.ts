import "server-only";
import { postCoverFamily } from "@/features/posts/tech-logos";
import { getPosts } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import type { NewsletterPost } from "../newsletter";

// Bài mới nhất cho tab Bản tin: tiêu đề, mô tả, đường dẫn hai thứ tiếng và ảnh bìa bản JPEG
// (public/email/covers, vẽ bằng scripts/build-email-assets.mjs) vì email không hiện WebP ở Outlook.
export async function getNewsletterPosts(limit = 15): Promise<NewsletterPost[]> {
  const [vi, en] = await Promise.all([getPosts("vi"), getPosts("en")]);
  const english = new Map(en.map((post) => [post.slug, post]));
  return vi.slice(0, limit).map((post) => {
    const family = postCoverFamily(post.slug, post.tags, stageOfPost(post.slug)?.id);
    const other = english.get(post.slug);
    return {
      slug: post.slug,
      date: post.date,
      coverPath: `/email/covers/${family}.jpg`,
      coverDarkPath: `/email/covers/${family}-dark.jpg`,
      copies: {
        vi: { title: post.title, description: post.description, path: `/posts/${post.slug}/` },
        ...(other ? { en: { title: other.title, description: other.description, path: `/en/posts/${post.slug}/` } } : {}),
      },
    };
  });
}
