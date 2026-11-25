import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc } from "@/features/posts/cover-src";
import type { PostMeta } from "@/features/posts/server/content";
import { localePath, type Locale } from "@/lib/i18n";
import type { RoadmapStage } from "./stages";

// Các chủ đề của một chặng: tên chủ đề và bài theo đúng thứ tự học. Chủ đề chưa có bài ghi rõ là đang viết.
export function StageNodes({ stage, posts, locale, emptyLabel }: { stage: RoadmapStage; posts: PostMeta[]; locale: Locale; emptyLabel: string }) {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  return (
    <div className="grid gap-x-10 gap-y-7 pt-2 pb-2 md:grid-cols-2">
      {stage.nodes.map((node) => {
        const nodePosts = node.posts.flatMap((slug) => bySlug.get(slug) ?? []);
        return (
          <section key={node.id}>
            <h3 className="text-[16px] font-semibold text-foreground">{node.title[locale]}</h3>
            {nodePosts.length === 0 ? (
              <p className="mt-1.5 text-[15px] text-muted-foreground">{emptyLabel}</p>
            ) : (
              <ul className="mt-1.5 flex flex-col gap-1">
                {nodePosts.map((post) => (
                  <li key={post.slug}>
                    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group -mx-2 flex min-h-10 items-center gap-3 px-2 py-1.5 text-[15px] leading-6 text-foreground/85 transition-colors hover:bg-item-hover hover:text-foreground">
                      <PostCover src={postCoverSrc(locale, post.slug)} className="w-16 shrink-0 border border-border" />
                      <span className="flex-1 leading-snug">{post.title}</span>
                      <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{post.minutes}′</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
