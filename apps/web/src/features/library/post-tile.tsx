import { ArrowRight, Clock, Lock } from "lucide-react";
import Link from "next/link";
import { techStyle } from "@/features/interview/tech-logo";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { PostArt } from "@/features/posts/components/post-art";
import type { PostCardLabels } from "@/features/posts/components/post-card-view";
import { ReadCount } from "@/features/posts/components/read-count";
import { ProBadge } from "@/features/pro/pro-badge";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { LibraryPost } from "./filters";
import "@/features/notebook/book-colors.css";
import "@/features/notebook/notebook.css";
import "./library.css";

// Bìa một bài: nền nhạt màu của chặng, tiêu đề là chữ lớn, hình theo chủ đề. lead: bài lớn đầu trang, có mô tả và nút.
// area: tên khu vực, ghi thay tên chặng cho bài không thuộc lộ trình.
export function PostTile({ post, labels, locale, lead, area, className }: { post: LibraryPost; labels: PostCardLabels; locale: Locale; lead?: { read: string; kicker: string }; area?: string; className?: string }) {
  const topic = post.stage?.label ?? area;
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} prefetch={false} data-nb-book={post.look.cover} style={techStyle(post.look.art)} className={cn("pt", lead && "pt-lead", className)}>
      <span className="pt-top">
        <span className="min-w-0 truncate">{lead ? [lead.kicker, topic].filter(Boolean).join(" · ") : topic}</span>
        {/* Người đã có Pro không thấy nhãn; nhãn cao bằng dòng chữ nên ẩn đi không đổi chiều cao thẻ. */}
        {post.access && post.access !== "free" && <ProBadge className="bg-card text-[var(--nb-tint)]" />}
      </span>
      <span className="pt-title">{post.title}</span>
      {lead && <span className="pt-desc">{post.description}</span>}
      <PostArt art={post.look.art} className="pt-art" />
      <span className="pt-meta">
        <span className="flex items-center gap-1.5 tabular-nums">
          <Clock className="size-3.5" aria-hidden="true" />
          {labels.minutes}
          {post.status === "members" && <Lock className="ml-1.5 size-3.5" aria-label={labels.locked} />}
          <ReadCount slug={post.slug} locale={locale} className="ml-2" />
        </span>
        {post.level && labels.level && <LevelMeter level={post.level} label={labels.level} />}
      </span>
      {lead && (
        <span className="pt-read ps-action">
          {lead.read}
          <ArrowRight className="size-5" aria-hidden="true" />
        </span>
      )}
    </Link>
  );
}
