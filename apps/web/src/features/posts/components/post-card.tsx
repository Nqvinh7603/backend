import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { postCoverSrc } from "../cover-src";
import { coverTheme } from "../covers";
import { PostCover } from "./post-cover";
import { PostCardView, StageChip, type PostCardData, type PostCardLabels } from "./post-card-view";
import { ProBadge } from "@/features/pro/pro-badge";

type CardPost = Pick<PostMeta, "slug" | "title" | "description" | "tags" | "level" | "minutes" | "status" | "access">;

// Dữ liệu của card (PostCardView): chặng của bài tính ở đây, trên server.
export function postCardData(post: CardPost, locale: Locale): PostCardData {
  const stage = stageOfPost(post.slug);
  return {
    slug: post.slug,
    title: post.title,
    description: post.description,
    tags: post.tags,
    level: post.level,
    minutes: post.minutes,
    status: post.status,
    access: post.access,
    stage: stage ? { id: stage.id, label: stage.title[locale].replace(/^\d+\.\s*/, ""), color: coverTheme(stage.id).bg } : undefined,
  };
}

export function postCardLabels(post: Pick<PostMeta, "minutes" | "level">, locale: Locale): PostCardLabels {
  const strings = getStrings(locale);
  return { minutes: strings.web.minutes(post.minutes), level: post.level ? strings.levels[post.level] : undefined, locked: locale === "vi" ? "Cần đăng nhập" : "Sign-in required" };
}

// Card bài viết cho lưới (Hôm nay, khung tĩnh của Thư viện): xem PostCardView.
export function PostCard({ post, locale, priority, className }: { post: CardPost; locale: Locale; priority?: boolean; className?: string }) {
  return <PostCardView post={postCardData(post, locale)} labels={postCardLabels(post, locale)} locale={locale} priority={priority} className={className} />;
}

// Chặng của bài: ô vuông màu chặng (cùng màu nền ảnh bìa) + tên chặng.
export function StageBadge({ stageId, label, className }: { stageId: string; label: string; className?: string }) {
  return <StageChip color={coverTheme(stageId).bg} label={label} className={className} />;
}

// Dòng gọn có ảnh bìa nhỏ (Bài liên quan ở cột phải, cuối bài).
export function PostMini({ post, locale }: { post: Pick<PostMeta, "slug" | "title" | "minutes" | "access">; locale: Locale }) {
  const strings = getStrings(locale);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-3 py-3">
      <PostCover src={postCoverSrc(locale, post.slug)} className="border border-border" />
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
