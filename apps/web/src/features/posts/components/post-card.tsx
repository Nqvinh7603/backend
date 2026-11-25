import { Clock } from "lucide-react";
import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { postCoverSrc } from "../cover-src";
import { coverTheme } from "../covers";
import { LevelMeter } from "./level-meter";
import { PostCover } from "./post-cover";

type CardPost = Pick<PostMeta, "slug" | "title" | "description" | "tags" | "level" | "minutes">;

// Card bài viết cho lưới (Thư viện, Hôm nay): bìa 16:9, chặng, tiêu đề 2 dòng, mô tả 2 dòng, tối đa 3 tag, phút đọc và cấp độ.
// Khung kẻ tóc, không bóng; rê chuột chỉ đậm viền và phóng nhẹ bìa.
export function PostCard({ post, locale, priority, className }: { post: CardPost; locale: Locale; priority?: boolean; className?: string }) {
  const strings = getStrings(locale);
  const stage = stageOfPost(post.slug);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className={cn("group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong", className)}>
      <PostCover src={postCoverSrc(locale, post.slug)} priority={priority} className="border-b border-border" />
      <span className="flex flex-1 flex-col p-4 sm:p-5">
        {stage && <StageBadge stageId={stage.id} label={stage.title[locale].replace(/^\d+\.\s*/, "")} />}
        <span className="mt-3 line-clamp-2 text-[17px] leading-6 font-semibold tracking-[-0.01em] text-foreground underline-offset-4 group-hover:text-primary">{post.title}</span>
        <span className="mt-1.5 line-clamp-2 text-[14.5px] leading-[22px] text-muted-foreground">{post.description}</span>
        {post.tags.length > 0 && (
          <span className="mt-3 flex h-5 flex-wrap gap-x-3 overflow-hidden text-[13px] leading-5 text-muted-foreground/90">
            {post.tags.slice(0, 3).map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </span>
        )}
        <span className="min-h-4 flex-1" aria-hidden="true" />
        <span className="flex items-center justify-between gap-3 border-t border-border pt-3 text-[13px] text-muted-foreground">
          <span className="flex items-center gap-1.5 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            {strings.web.minutes(post.minutes)}
          </span>
          {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} />}
        </span>
      </span>
    </Link>
  );
}

// Chặng của bài: ô vuông màu chặng (cùng màu nền ảnh bìa) + tên chặng.
export function StageBadge({ stageId, label, className }: { stageId: string; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 w-fit items-center gap-1.5 bg-muted px-2 text-[12.5px] font-medium text-foreground/80", className)}>
      <span className="size-2 shrink-0" style={{ backgroundColor: coverTheme(stageId).bg }} aria-hidden="true" />
      {label}
    </span>
  );
}

// Dòng gọn có ảnh bìa nhỏ (Bài liên quan ở cột phải, cuối bài).
export function PostMini({ post, locale }: { post: Pick<PostMeta, "slug" | "title" | "minutes">; locale: Locale }) {
  const strings = getStrings(locale);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-3 py-3">
      <PostCover src={postCoverSrc(locale, post.slug)} className="border border-border" />
      <span className="min-w-0">
        <span className="line-clamp-2 text-[14px] leading-5 font-medium text-foreground group-hover:text-primary">{post.title}</span>
        <span className="mt-1 block text-[12.5px] text-muted-foreground tabular-nums">{strings.web.minutes(post.minutes)}</span>
      </span>
    </Link>
  );
}
