"use client";

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { isPostRead } from "@/features/me/overview";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { PostCover } from "@/features/posts/components/post-cover";
import { postCoverSrc } from "@/features/posts/cover-src";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { pathProgress, type PathStage, type StageProgress } from "./path";
import { roadmapStrings } from "./strings";

// Lộ trình: trả lời "đang ở đâu, học gì tiếp, đường đi ra sao".
// Đầu trang là một dòng tiến độ (vạch chia tám đoạn theo số bài mỗi chặng) và một nút Học tiếp; dưới là tám chặng xếp dọc,
// chỉ chặng đang học mở sẵn. Tiến độ đọc từ kho trên máy (đã gộp với tài khoản); lần vẽ đầu trên server là bản rỗng.
export function RoadmapView({ locale, stages }: { locale: Locale; stages: PathStage[] }) {
  const text = roadmapStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const progress = pathProgress(stages, (slug) => isHydrated && isPostRead(store, slug));
  const byId = new Map(progress.stages.map((item) => [item.id, item]));
  const currentIndex = stages.findIndex((stage) => stage.id === progress.currentId);
  const isOpen = (id: string) => toggled[id] ?? (id === hash || (isHydrated && id === progress.currentId) || (!isHydrated && id === stages[0]?.id));

  return (
    <>
      <section className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-5 border-y border-border py-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <p className="text-[16px] leading-6 font-semibold text-foreground tabular-nums">{isHydrated ? text.summary(progress.read, progress.total) : text.summary(0, progress.total)}</p>
          <p className="mt-0.5 min-h-[22px] text-[14px] leading-[22px] text-muted-foreground">
            {isHydrated && (currentIndex >= 0 ? (progress.read ? text.summaryAt : text.summaryStart)(currentIndex + 1, stages[currentIndex].title) : text.summaryDone)}
          </p>
          <ol className="mt-3 flex gap-[3px]" aria-hidden="true">
            {progress.stages.map((item, index) => (
              <li key={item.id} className="h-1.5 bg-border" style={{ flexGrow: item.total, flexBasis: 0 }} title={`${index + 1}. ${stages[index].title}`}>
                <span className="block h-full bg-primary" style={{ width: `${item.total ? (item.read / item.total) * 100 : 0}%` }} />
              </li>
            ))}
          </ol>
        </div>
        <div className="min-h-12 min-w-0">
          {isHydrated && (
            <Button asChild size="lg" className="h-12 w-full justify-between gap-3 md:w-auto md:max-w-[24rem]">
              <Link href={progress.next ? localePath(locale, `/posts/${progress.next.slug}/`) : localePath(locale, "/interview/review/")}>
                <span className="min-w-0 truncate">
                  {progress.next ? (
                    <>
                      <span className="mr-3 border-r border-primary-foreground/35 pr-3 font-normal">{progress.read ? text.continue : text.start}</span>
                      {progress.next.title}
                    </>
                  ) : (
                    text.reviewAll
                  )}
                </span>
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          )}
        </div>
      </section>

      <ol className="mt-2">
        {stages.map((stage, index) => (
          <StageItem
            key={stage.id}
            locale={locale}
            stage={stage}
            number={index + 1}
            progress={byId.get(stage.id)!}
            isHydrated={isHydrated}
            isCurrent={isHydrated && stage.id === progress.currentId}
            isLast={index === stages.length - 1}
            isOpen={isOpen(stage.id)}
            onOpenChange={(open) => setToggled((prev) => ({ ...prev, [stage.id]: open }))}
            isRead={(slug) => isHydrated && isPostRead(store, slug)}
            nextSlug={isHydrated ? progress.next?.slug : undefined}
          />
        ))}
      </ol>
    </>
  );
}

type ItemProps = {
  locale: Locale;
  stage: PathStage;
  number: number;
  progress: StageProgress;
  isHydrated: boolean;
  isCurrent: boolean;
  isLast: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  isRead: (slug: string) => boolean;
  nextSlug?: string;
};

function StageItem({ locale, stage, number, progress, isHydrated, isCurrent, isLast, isOpen, onOpenChange, isRead, nextSlug }: ItemProps) {
  const text = roadmapStrings(locale);
  const status = isHydrated ? text.status[progress.status] : "";
  const seen = new Set<string>();
  const groups = stage.groups.map((group) => ({ ...group, posts: group.posts.filter((post) => !seen.has(post.slug) && Boolean(seen.add(post.slug))) })).filter((group) => group.posts.length > 0);

  return (
    <li id={stage.id} className="relative scroll-mt-20 pl-11 sm:pl-14" style={{ "--stage": stage.color } as CSSProperties}>
      {/* Đường ray nối các chặng: ô vuông màu chặng mang số thứ tự, kẻ tóc dọc nối xuống chặng sau. */}
      {!isLast && <span className="absolute top-12 bottom-0 left-4 w-px bg-border" aria-hidden="true" />}
      <span
        className={cn(
          "absolute top-4 left-0 flex size-8 items-center justify-center bg-(--stage) text-[14px] font-semibold text-white tabular-nums dark:outline dark:outline-1 dark:outline-white/15",
          isCurrent && "outline-2 outline-offset-2 outline-primary dark:outline-2 dark:outline-primary",
        )}
        aria-hidden="true"
      >
        {progress.status === "done" && isHydrated ? <Check className="size-4" strokeWidth={3} /> : number}
      </span>
      <Collapsible open={isOpen} onOpenChange={onOpenChange} className="border-b border-border">
        <CollapsibleTrigger className="group w-full cursor-pointer py-4 text-left">
          <span className="flex items-start gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-muted-foreground tabular-nums">
                {text.stage(number)}
                {status && <span className={cn("ml-3 font-medium", progress.status === "done" ? "text-signal-ok" : "text-primary")}>{status}</span>}
              </span>
              <span className="mt-0.5 block text-[18px] leading-7 font-semibold text-foreground group-hover:text-primary">{stage.title}</span>
              <span className="mt-0.5 block text-[15px] leading-6 text-muted-foreground">{stage.goal}</span>
            </span>
            <ChevronDown className="mt-6 size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
          </span>
          <span className="mt-3 flex items-center gap-4">
            <LevelMeter level={stage.level} label={stage.levelLabel} className="w-20 shrink-0" />
            <span className="h-1 flex-1 bg-border" aria-hidden="true">
              <span className="block h-full bg-primary" style={{ width: `${progress.total ? (progress.read / progress.total) * 100 : 0}%` }} />
            </span>
            <span className="w-16 shrink-0 text-right text-[13px] text-muted-foreground tabular-nums">{isHydrated ? text.count(progress.read, progress.total) : text.count(0, progress.total)}</span>
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="pb-5">
          {groups.map((group) => (
            <section key={group.title} className="mt-3 first:mt-0">
              <h3 className="py-1.5 text-[14px] font-semibold text-muted-foreground">{group.title}</h3>
              <ul>
                {group.posts.map((post) => {
                  const read = isRead(post.slug);
                  const isNext = post.slug === nextSlug;
                  return (
                    <li key={post.slug}>
                      <Link
                        href={localePath(locale, `/posts/${post.slug}/`)}
                        className={cn("group/row -mx-2 flex min-h-11 items-center gap-3 px-2 py-1.5 transition-colors hover:bg-item-hover", isNext && "bg-primary-light hover:bg-primary-light")}
                      >
                        <span className={cn("flex size-5 shrink-0 items-center justify-center border", read ? "border-primary bg-primary text-primary-foreground" : "border-border-strong")}>
                          {read && <Check className="size-3.5" strokeWidth={3} />}
                          <span className="sr-only">{read ? text.read : ""}</span>
                        </span>
                        <PostCover src={postCoverSrc(locale, post.slug)} className="w-16 shrink-0 border border-border max-sm:hidden" />
                        <span className={cn("min-w-0 flex-1 text-[15px] leading-6", read ? "text-muted-foreground" : "text-foreground", "group-hover/row:text-primary")}>
                          {post.title}
                          {isNext && <span className="ml-2 text-[13px] font-medium whitespace-nowrap text-primary">{text.next}</span>}
                        </span>
                        <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">{text.minutes(post.minutes)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {stage.exercises.length > 0 && (
            <div className="mt-4 border-t border-border pt-4 text-[14px]">
              <p className="text-muted-foreground">{text.exercises}:</p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {stage.exercises.map((exercise) => (
                  <li key={exercise.href} className="flex gap-2">
                    <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{String(exercise.number).padStart(2, "0")}</span>
                    <Link href={exercise.href} className="font-medium text-primary underline-offset-4 hover:underline">
                      {exercise.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {stage.topics.length > 0 && (
            <p className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-border pt-4 text-[14px]">
              <span className="text-muted-foreground">{text.practice}:</span>
              {stage.topics.map((topic) => (
                <Link key={topic.href} href={topic.href} className="font-medium text-primary underline-offset-4 hover:underline">
                  {topic.title}
                </Link>
              ))}
            </p>
          )}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function subscribeHash(listener: () => void) {
  addEventListener("hashchange", listener);
  return () => removeEventListener("hashchange", listener);
}

function readHash() {
  return decodeURIComponent(location.hash.slice(1));
}
