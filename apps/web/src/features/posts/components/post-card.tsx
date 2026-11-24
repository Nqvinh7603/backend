import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { stageOfPost } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { postCoverFamily } from "../tech-logos";
import { LevelMeter } from "./level-meter";
import { TechCover } from "./tech-cover";

// Bài viết dạng khối dọc (lưới bài mới): ảnh bìa theo chủ đề, chặng, tiêu đề, mô tả, thời gian đọc và cấp độ.
// Không khung, không bóng: ảnh bìa và chữ đứng thẳng trên nền trang.
export function PostCard({ post, locale }: { post: PostMeta; locale: Locale }) {
  const strings = getStrings(locale);
  const stage = stageOfPost(post.slug);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group flex flex-col">
      <TechCover family={postCoverFamily(post.slug, post.tags, stage?.id)} className="aspect-[2/1] border border-border" />
      <PostText post={post} locale={locale} stageTitle={stage?.title[locale]} minutesLabel={strings.web.minutes(post.minutes)} levelLabel={post.level ? strings.levels[post.level] : undefined} className="mt-3" />
    </Link>
  );
}

// Bài viết dạng dòng ngang (thư viện): ảnh bìa nhỏ bên trái, chữ đọc trọn bên phải.
export function PostRow({ post, locale }: { post: PostMeta; locale: Locale }) {
  const strings = getStrings(locale);
  const stage = stageOfPost(post.slug);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-4 py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
      <TechCover family={postCoverFamily(post.slug, post.tags, stage?.id)} className="aspect-[2/1] border border-border" />
      <PostText post={post} locale={locale} stageTitle={stage?.title[locale]} minutesLabel={strings.web.minutes(post.minutes)} levelLabel={post.level ? strings.levels[post.level] : undefined} isRow />
    </Link>
  );
}

type TextProps = { post: Pick<PostMeta, "title" | "description" | "level">; locale: Locale; stageTitle?: string; minutesLabel: string; levelLabel?: string; isRow?: boolean; className?: string };

function PostText({ post, stageTitle, minutesLabel, levelLabel, isRow, className }: TextProps) {
  return (
    <span className={cn("flex min-w-0 flex-1 flex-col", className)}>
      {stageTitle && <span className="text-[13px] text-muted-foreground">{stageTitle.replace(/^\d+\.\s*/, "")}</span>}
      <span className="mt-0.5 line-clamp-2 text-[16px] leading-6 font-semibold text-foreground underline-offset-4 group-hover:text-primary group-hover:underline">{post.title}</span>
      <span className={cn("mt-1 line-clamp-2 text-[15px] leading-6 text-muted-foreground", isRow && "max-sm:hidden")}>{post.description}</span>
      <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        <span className="tabular-nums">{minutesLabel}</span>
        {post.level && levelLabel && <LevelMeter level={post.level} label={levelLabel} />}
      </span>
    </span>
  );
}
