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
import { ReadCount } from "./read-count";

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
  stage?: { id?: string; label: string; color: string };
};
export type PostCardLabels = { minutes: string; level?: string; locked: string };

// Card bài viết cho lưới (Thư viện, Hôm nay): bìa 16:9, chặng, tiêu đề 2 dòng, phút đọc (+ lượt đọc khi đủ nhiều) và cấp độ.
// Mô tả và tag bỏ (06/12/2026, phương án A "bớt chữ, thêm hình"): bìa đã nói chủ đề, tag tìm bằng ô tìm / Lọc thêm.
// `size="feature"`: bài nổi bật đầu Thư viện, tiêu đề lớn và có mô tả. Khung kẻ tóc, không bóng; rê chuột chỉ đậm viền.
export function PostCardView({ post, labels, locale, priority, size, className }: { post: PostCardData; labels: PostCardLabels; locale: Locale; priority?: boolean; size?: "feature"; className?: string }) {
  const isFeature = size === "feature";
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className={cn("group flex h-full flex-col border border-border bg-card transition-colors hover:border-border-strong", className)}>
      <PostCover src={postCoverSrc(locale, post.slug)} priority={priority} className="border-b border-border" />
      <span className={cn("flex flex-1 flex-col p-4", isFeature && "sm:p-5")}>
        <span className="flex items-center justify-between gap-3">
          {post.stage ? <StageChip color={post.stage.color} label={post.stage.label} /> : <span />}
          {/* Bài cần Pro (khách / thành viên chỉ đọc được phần đầu bài): nhãn nhỏ góc phải, người đã Pro không thấy. */}
          {post.access && post.access !== "free" && <ProBadge />}
        </span>
        {isFeature ? (
          <>
            <span className="mt-3 text-title-sm text-pretty text-foreground group-hover:text-primary sm:text-heading">{post.title}</span>
            <span className="mt-2 line-clamp-2 text-desc text-muted-foreground">{post.description}</span>
          </>
        ) : (
          <span className="mt-3 line-clamp-2 text-item text-foreground group-hover:text-primary" title={post.title}>
            {post.title}
          </span>
        )}
        <span className="min-h-3 flex-1" aria-hidden="true" />
        <span className="mt-3 flex items-center justify-between gap-3 text-meta font-medium text-muted-foreground">
          <span className="flex items-center gap-1.5 tabular-nums">
            <Clock className="size-3.5" aria-hidden="true" />
            {labels.minutes}
            {/* Bài chỉ cho thành viên: ổ khoá như mục cần đăng nhập ở sidebar; mở ra thì proxy mời đăng nhập. */}
            {post.status === "members" && <Lock className="ml-1.5 size-3.5" aria-label={labels.locked} />}
            {/* Lượt đọc cạnh phút đọc, chỉ khi bài đã có từ 50 lượt (dưới ngưỡng không hiện gì). */}
            <ReadCount slug={post.slug} locale={locale} className="ml-2" />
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
