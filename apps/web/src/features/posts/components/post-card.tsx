import { Clock, Lock } from "lucide-react";
import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { postCoverSrc } from "../cover-src";
import { coverTheme } from "../covers";
import { LevelMeter } from "./level-meter";
import { PostCover } from "./post-cover";
import { ProBadge } from "@/features/pro/pro-badge";

type CardPost = Pick<PostMeta, "slug" | "title" | "description" | "tags" | "level" | "minutes" | "status" | "access">;

// Card bài viết cho lưới (Thư viện, Hôm nay): bìa 16:9, chặng, tiêu đề 2 dòng, mô tả 2 dòng, tối đa 3 tag, phút đọc và cấp độ.
// Khung kẻ tóc, không bóng; rê chuột chỉ đậm viền và phóng nhẹ bìa.
export function PostCard({ post, locale, priority, className }: { post: CardPost; locale: Locale; priority?: boolean; className?: string }) {
  const strings = getStrings(locale);
  const stage = stageOfPost(post.slug);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className={cn("group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong", className)}>
      <PostCover src={postCoverSrc(locale, post.slug)} priority={priority} className="border-b border-border" />
      <span className="flex flex-1 flex-col p-4 sm:p-5">
        <span className="flex items-center justify-between gap-3">
          {stage ? <StageBadge stageId={stage.id} label={stage.title[locale].replace(/^\d+\.\s*/, "")} /> : <span />}
          {/* Bài cần Pro (khách / thành viên chỉ đọc được phần đầu bài): nhãn nhỏ góc phải, người đã Pro không thấy. */}
          {post.access && post.access !== "free" && <ProBadge />}
        </span>
        <span className="mt-3 line-clamp-2 text-item text-foreground underline-offset-4 group-hover:text-primary" title={post.title}>{post.title}</span>
        <span className="mt-1.5 line-clamp-2 text-desc text-muted-foreground">{post.description}</span>
        {post.tags.length > 0 && (
          <span className="mt-3 flex h-4 flex-wrap gap-x-3 overflow-hidden text-tag text-muted-foreground">
            {post.tags.slice(0, 3).map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </span>
        )}
        <span className="min-h-4 flex-1" aria-hidden="true" />
        <span className="flex items-center justify-between gap-3 border-t border-border pt-3 text-meta font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            {strings.web.minutes(post.minutes)}
            {/* Bài chỉ cho thành viên: ổ khoá như mục cần đăng nhập ở sidebar; mở ra thì proxy mời đăng nhập. */}
            {post.status === "members" && <Lock className="ml-1.5 size-3.5" aria-label={locale === "vi" ? "Cần đăng nhập" : "Sign-in required"} />}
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
    <span className={cn("inline-flex h-6 w-fit items-center gap-1.5 bg-muted px-2 text-tag text-foreground", className)}>
      <span className="size-2 shrink-0" style={{ backgroundColor: coverTheme(stageId).bg }} aria-hidden="true" />
      {label}
    </span>
  );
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
