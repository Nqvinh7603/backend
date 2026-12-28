import { Lock } from "lucide-react";
import Link from "next/link";
import type { PostCardLabels } from "@/features/posts/card-data";
import { ReadCount } from "@/features/posts/components/read-count";
import { ProBadge } from "@/features/pro/pro-badge";
import { localePath, type Locale } from "@/lib/i18n";
import type { LibraryPost } from "./filters";
import "./library.css";

// Một bài trong mục lục (Thư viện, trang chủ): tiêu đề, một câu mô tả, rồi dòng nhỏ cho biết đọc mất bao lâu và dành cho ai.
export function PostRow({ post, labels, locale }: { post: LibraryPost; labels: PostCardLabels; locale: Locale }) {
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} prefetch={false} className="pr-row">
      <span className="pr-title">{post.title}</span>
      <span className="pr-desc">{post.description}</span>
      <span className="pr-meta">
        <span>{labels.minutes}</span>
        {labels.level && <span>{labels.level}</span>}
        {post.topic && <span>{post.topic}</span>}
        <ReadCount slug={post.slug} locale={locale} />
        {post.status === "members" && <Lock className="size-3.5" aria-label={labels.locked} />}
        {/* Người đã có Pro không thấy nhãn; nhãn cao bằng dòng chữ nên ẩn đi không đổi chiều cao. */}
        {post.access && post.access !== "free" && <ProBadge />}
      </span>
    </Link>
  );
}
