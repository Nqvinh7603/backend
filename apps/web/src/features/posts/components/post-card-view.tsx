import { Clock, Lock } from "lucide-react";
import Link from "next/link";
import type { Access, Visibility } from "@/features/content/status";
import type { Level } from "@/features/posts/server/content";
import { ProBadge } from "@/features/pro/pro-badge";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { postCoverSrc } from "../cover-src";
import { LevelMeter } from "./level-meter";
import { PostCover } from "./post-cover";

// Dữ liệu tối thiểu để vẽ một card: tên chặng và màu chặng đã tính sẵn trên server, nên phần này không kéo dữ liệu lộ trình
// hay toàn bộ chữ i18n vào trình duyệt. Thư viện (client) vẽ card từ đúng mảng này, không nhận 180 card dựng sẵn trong RSC.
export type PostCardData = {
  slug: string;
  title: string;
  description: string;
  tags: string[];
  level?: Level;
  minutes: number;
  status?: Visibility;
  access?: Access;
  stage?: { label: string; color: string };
};
export type PostCardLabels = { minutes: string; level?: string; locked: string };

// Card bài viết cho lưới (Thư viện, Hôm nay): bìa 16:9, chặng, tiêu đề 2 dòng, mô tả 2 dòng, tối đa 3 tag, phút đọc và cấp độ.
// Khung kẻ tóc, không bóng; rê chuột chỉ đậm viền và phóng nhẹ bìa.
export function PostCardView({ post, labels, locale, priority, className }: { post: PostCardData; labels: PostCardLabels; locale: Locale; priority?: boolean; className?: string }) {
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className={cn("group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong", className)}>
      <PostCover src={postCoverSrc(locale, post.slug)} priority={priority} className="border-b border-border" />
      <span className="flex flex-1 flex-col p-4 sm:p-5">
        <span className="flex items-center justify-between gap-3">
          {post.stage ? <StageChip color={post.stage.color} label={post.stage.label} /> : <span />}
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
            {labels.minutes}
            {/* Bài chỉ cho thành viên: ổ khoá như mục cần đăng nhập ở sidebar; mở ra thì proxy mời đăng nhập. */}
            {post.status === "members" && <Lock className="ml-1.5 size-3.5" aria-label={labels.locked} />}
          </span>
          {post.level && labels.level && <LevelMeter level={post.level} label={labels.level} />}
        </span>
      </span>
    </Link>
  );
}

// Chặng của bài: ô vuông màu chặng (cùng màu nền ảnh bìa) + tên chặng.
export function StageChip({ color, label, className }: { color: string; label: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 w-fit items-center gap-1.5 bg-muted px-2 text-tag text-foreground", className)}>
      <span className="size-2 shrink-0" style={{ backgroundColor: color }} aria-hidden="true" />
      {label}
    </span>
  );
}
