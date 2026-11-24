import { Clock } from "lucide-react";
import Link from "next/link";
import type { PostMeta } from "@/features/posts/server/content";
import { stageOfPost, stageTone } from "@/features/roadmap/stages";
import { getStrings, localePath, type Locale } from "@/lib/i18n";
import { LevelMeter } from "./level-meter";
import { postCoverLogos } from "../tech-logos";
import { TechCover } from "./tech-cover";

// Card bài viết: ảnh bìa theo chặng, cấp độ, tiêu đề hai dòng, mô tả hai dòng, thời gian đọc.
export function PostCard({ post, locale }: { post: PostMeta; locale: Locale }) {
  const strings = getStrings(locale);
  const stage = stageOfPost(post.slug);
  const tone = stage ? stageTone[stage.id] : { tone: 7, badge: "Backend" };
  const logos = postCoverLogos(post.slug, post.tags, stage?.id);
  return (
    <Link href={localePath(locale, `/posts/${post.slug}/`)} className="group flex flex-col overflow-hidden rounded-2xl bg-card shadow-card ring-1 ring-black/3 transition-shadow hover:shadow-card-hover dark:ring-white/10">
      <div className="relative">
        <TechCover logos={logos} label={logos[0].title} tone={tone.tone} stageId={stage?.id} className="aspect-[16/8]" />
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        {stage && <p className="text-xs font-medium text-muted-foreground">{stage.title[locale].replace(/^\d+\.\s*/, "")}</p>}
        <h3 className="mt-1 line-clamp-2 text-base leading-6 font-bold text-foreground group-hover:text-primary">{post.title}</h3>
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{post.description}</p>
        <p className="mt-auto flex items-center gap-4 pt-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5" />
            {strings.web.minutes(post.minutes)}
          </span>
          {post.level && <LevelMeter level={post.level} label={strings.levels[post.level]} />}
        </p>
      </div>
    </Link>
  );
}
