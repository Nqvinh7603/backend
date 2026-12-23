import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { ProBadge } from "@/features/pro/pro-badge";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { areaNames, type Area } from "@shared/lib/taxonomy";
import type { PostCardData, PostCardLabels } from "../card-data";
import { postLook } from "../post-look";
import { PostThumb } from "./post-head";

type CardPost = Pick<PostMeta, "slug" | "title" | "description" | "tags" | "level" | "minutes" | "status" | "access" | "area">;

// Dữ liệu của thẻ (library/post-tile.tsx): chặng của bài tính ở đây, trên server.
export function postCardData(post: CardPost, locale: Locale): PostCardData {
  const stage = stageOfPost(post.slug);
  const label = stage?.title[locale].replace(/^\d+\.\s*/, "");
  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    tags: post.tags,
    level: post.level,
    minutes: post.minutes,
    status: post.status,
    access: post.access,
    stage: stage && label ? { id: stage.id, label } : undefined,
    topic: label ?? areaNames[post.area as Area]?.[locale],
  };
}

export function postCardLabels(post: Pick<PostMeta, "minutes" | "level">, locale: Locale): PostCardLabels {
  const strings = getStrings(locale);
  return { minutes: strings.web.minutes(post.minutes), level: post.level ? strings.levels[post.level] : undefined, locked: locale === "vi" ? "Cần đăng nhập" : "Sign-in required" };
}

// Dòng gọn có ô hình nhỏ (Bài liên quan ở cột phải, cuối bài).
export function PostMini({ post, locale }: { post: Pick<PostMeta, "slug" | "title" | "minutes" | "access" | "area">; locale: Locale }) {
  const strings = getStrings(locale);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 py-3">
      <PostThumb look={postLook(post, stageOfPost(post.slug)?.id)} />
      <span className="min-w-0">
        <span className="line-clamp-2 text-ui font-bold text-foreground group-hover:text-primary" title={post.title}>{post.title}</span>
        <span className="mt-1 flex items-center gap-2 text-meta text-muted-foreground tabular-nums">
          {strings.web.minutes(post.minutes)}
          {post.access && post.access !== "free" && <ProBadge />}
        </span>
      </span>
    </Link>
  );
}
