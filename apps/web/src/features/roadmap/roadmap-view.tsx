"use client";

import { ArrowRight, Check, ChevronDown, Hammer, Lock, MessageCircleQuestion, Play } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { MemberLink } from "@/features/access/member-link";
import { useCurrentUser } from "@/features/auth/current-user";
import { isPostRead } from "@/features/me/overview";
import { LevelMeter } from "@/features/posts/components/level-meter";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { groupProgress, pathProgress, stageGroups, type NodeLink, type PathGroup, type PathStage, type StageProgress } from "./path";
import { roadmapStrings } from "./strings";

type Text = ReturnType<typeof roadmapStrings>;

// Lộ trình: trả lời "đang ở đâu, học gì tiếp, đường đi ra sao".
// Trên cùng là dải Học tiếp (bài kế tiếp, phút đọc, một nút); dưới là bản đồ tám chặng (ô vuông màu chặng nối bằng đường ray,
// đoạn ray đã đi xong tô màu nhấn); rồi tám chặng xếp dọc, chặng đang học mở sẵn thành lưới thẻ chủ đề.
// Tiến độ chỉ hiện cho người đã đăng nhập, đọc từ kho trên máy (đã gộp với tài khoản). Khách và lần vẽ đầu trên server thấy cùng
// một khung không số đọc, nên trang công khai (SEO) có đủ link mọi bài: danh sách bài bị thu gọn chỉ ẩn bằng `hidden`.
export function RoadmapView({ locale, stages }: { locale: Locale; stages: PathStage[] }) {
  const text = roadmapStrings(locale);
  const store = useProgress();
  const isHydrated = useHydrated();
  const { user } = useCurrentUser();
  const hash = useSyncExternalStore(subscribeHash, readHash, () => "");
  const [toggled, setToggled] = useState<Record<string, boolean>>({});

  const showProgress = isHydrated && Boolean(user);
  const isRead = (slug: string) => showProgress && isPostRead(store, slug);
  const progress = pathProgress(stages, isRead);
  const byId = new Map(progress.stages.map((item) => [item.id, item]));
  const currentIndex = stages.findIndex((stage) => stage.id === progress.currentId);
  const isOpen = (id: string) => toggled[id] ?? (id === hash || id === (progress.currentId ?? stages[0]?.id));
  const open = (id: string) => setToggled((prev) => ({ ...prev, [id]: true }));
  const mapRef = useRef<HTMLOListElement>(null);

  // Màn hẹp: bản đồ cuộn ngang, kéo trạm đang học vào tầm nhìn (chỉ cuộn khung bản đồ, không cuộn trang).
  useEffect(() => {
    const list = mapRef.current;
    const stop = list?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement;
    if (list && stop && list.scrollWidth > list.clientWidth) list.scrollLeft = stop.offsetLeft - 16;
  }, [progress.currentId, showProgress]);

  return (
    <>
      <ContinueStrip locale={locale} text={text} progress={showProgress ? progress : undefined} next={progress.next} stageNumber={currentIndex + 1} isGuest={isHydrated && !user} />

      <nav aria-label={text.map} className="mt-8">
        <ol ref={mapRef} className="scrollbar-clean relative -mx-4 flex snap-x overflow-x-auto px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-4 md:overflow-visible xl:grid-cols-8">
          {stages.map((stage, index) => (
            <MapStop key={stage.id} stage={stage} number={index + 1} progress={byId.get(stage.id)!} showProgress={showProgress} isCurrent={showProgress && stage.id === progress.currentId} isLast={index === stages.length - 1} text={text} onOpen={() => open(stage.id)} />
          ))}
        </ol>
      </nav>

      <ol className="mt-10 border-t border-border">
        {stages.map((stage, index) => (
          <StageSection
            key={stage.id}
            locale={locale}
            text={text}
            stage={stage}
            number={index + 1}
            progress={byId.get(stage.id)!}
            showProgress={showProgress}
            isOpen={isOpen(stage.id)}
            onToggle={() => setToggled((prev) => ({ ...prev, [stage.id]: !isOpen(stage.id) }))}
            isRead={isRead}
            nextSlug={showProgress ? progress.next?.slug : undefined}
          />
        ))}
      </ol>
    </>
  );
}

type Next = { slug: string; title: string; minutes: number } | undefined;

// Dải Học tiếp: một việc, một nút. Khách thấy bài đầu tiên của lộ trình và một dòng mời đăng nhập để lưu tiến độ.
function ContinueStrip({ locale, text, progress, next, stageNumber, isGuest }: { locale: Locale; text: Text; progress?: ReturnType<typeof pathProgress>; next: Next; stageNumber: number; isGuest: boolean }) {
  const hasRead = Boolean(progress?.read);
  const href = next ? localePath(locale, `/posts/${next.slug}/`) : localePath(locale, "/interview/review/");
  const loginHref = `${localePath(locale, "/login/")}?next=${encodeURIComponent(localePath(locale, "/roadmap/"))}`;
  return (
    <section className="mt-6 grid grid-cols-[minmax(0,1fr)] items-center gap-x-8 gap-y-4 border border-border bg-card px-5 py-5 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <p className="text-label text-primary">{next ? (hasRead ? text.continueAt(stageNumber) : text.startAt(Math.max(stageNumber, 1))) : text.summaryDone}</p>
        {next && <p className="mt-1.5 text-subhead text-balance text-foreground">{next.title}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-meta text-muted-foreground tabular-nums">
          {next && <span>{text.minutes(next.minutes)}</span>}
          {progress && <span>{text.summary(progress.read, progress.total)}</span>}
          {isGuest && (
            <a href={loginHref} className="inline-flex min-h-6 items-center font-medium text-muted-foreground underline underline-offset-4 hover:text-primary">
              {text.signIn}
            </a>
          )}
        </p>
      </div>
      <Button asChild size="lg" className="h-12 w-full gap-3 px-6 md:w-auto">
        <MemberLink href={href}>
          {next ? (hasRead ? text.continue : text.start) : text.reviewAll}
          <ArrowRight className="size-4" />
        </MemberLink>
      </Button>
    </section>
  );
}

// Một trạm trên bản đồ: ô vuông màu chặng mang số (xong thì dấu tích), đường ray sang trạm sau, tên, cấp độ, vạch tiến độ.
function MapStop({ stage, number, progress, showProgress, isCurrent, isLast, text, onOpen }: { stage: PathStage; number: number; progress: StageProgress; showProgress: boolean; isCurrent: boolean; isLast: boolean; text: Text; onOpen: () => void }) {
  const isDone = showProgress && progress.status === "done";
  return (
    <li className="relative w-40 shrink-0 snap-start md:w-auto" style={{ "--stage": stage.color } as CSSProperties}>
      {!isLast && <span className={cn("absolute top-[2.0625rem] -right-3 left-12 z-10 h-0.5", isDone ? "bg-primary" : "bg-border-strong")} aria-hidden="true" />}
      <a href={`#${stage.id}`} onClick={onOpen} aria-current={isCurrent ? "step" : undefined} className={cn("group relative flex h-full flex-col px-3 pt-4 pb-4 transition-colors hover:bg-item-hover", isCurrent && "bg-primary-light hover:bg-primary-light")}>
        <span className={cn("relative flex size-9 items-center justify-center bg-[var(--stage)] text-ui font-bold text-white tabular-nums", isCurrent && "outline-2 outline-offset-2 outline-primary")} aria-hidden="true">
          {isDone ? <Check className="size-4" strokeWidth={3} /> : number}
        </span>
        <span className="mt-3 line-clamp-2 min-h-10 text-ui font-semibold text-foreground group-hover:text-primary">{stage.title}</span>
        <LevelMeter level={stage.level} label={stage.levelLabel} className="mt-1.5" />
        <span className="mt-auto flex items-center gap-2 pt-3">
          {showProgress ? (
            <>
              <span className="h-1 flex-1 bg-border" aria-hidden="true">
                <span className="block h-full bg-primary" style={{ width: `${progress.total ? (progress.read / progress.total) * 100 : 0}%` }} />
              </span>
              <span className="text-meta text-muted-foreground tabular-nums">
                {progress.read}/{progress.total}
              </span>
            </>
          ) : (
            <span className="text-meta text-muted-foreground tabular-nums">{text.posts(progress.total)}</span>
          )}
        </span>
        {isCurrent && <span className="sr-only">{text.status.doing}</span>}
      </a>
    </li>
  );
}

type SectionProps = {
  locale: Locale;
  text: Text;
  stage: PathStage;
  number: number;
  progress: StageProgress;
  showProgress: boolean;
  isOpen: boolean;
  onToggle: () => void;
  isRead: (slug: string) => boolean;
  nextSlug?: string;
};

// Một chặng: dòng đầu bấm để mở / thu; mở ra là lưới thẻ chủ đề và một dòng link luyện phỏng vấn của chặng.
function StageSection({ locale, text, stage, number, progress, showProgress, isOpen, onToggle, isRead, nextSlug }: SectionProps) {
  const status = showProgress ? text.status[progress.status] : "";
  const groups = stageGroups(stage);
  const panelId = `${stage.id}-topics`;
  return (
    <li id={stage.id} className="scroll-mt-20 border-b border-border" style={{ "--stage": stage.color } as CSSProperties}>
      <button type="button" onClick={onToggle} aria-expanded={isOpen} aria-controls={panelId} className="group flex w-full cursor-pointer items-center gap-4 py-4 text-left">
        <span className="flex size-8 shrink-0 items-center justify-center bg-[var(--stage)] text-ui font-bold text-white tabular-nums" aria-hidden="true">
          {showProgress && progress.status === "done" ? <Check className="size-4" strokeWidth={3} /> : number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-label text-muted-foreground tabular-nums">
            {text.stage(number)}
            {status && <span className={cn("ml-3", progress.status === "done" ? "text-signal-ok" : "text-primary")}>{status}</span>}
          </span>
          <span className="mt-0.5 block text-subhead text-foreground group-hover:text-primary">{stage.title}</span>
          <span className="mt-0.5 hidden text-desc text-muted-foreground sm:block">{stage.goal}</span>
        </span>
        <span className="hidden shrink-0 text-meta text-muted-foreground tabular-nums sm:block">{showProgress ? text.count(progress.read, progress.total) : text.posts(progress.total)}</span>
        <ChevronDown className={cn("size-5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
      </button>
      <div id={panelId} hidden={!isOpen} className="pb-6">
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((group) => (
            <TopicCard key={group.title} locale={locale} text={text} group={group} showProgress={showProgress} isRead={isRead} nextSlug={nextSlug} />
          ))}
        </ul>
        {stage.topics.length > 0 && (
          <p className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-ui">
            <span className="text-muted-foreground">{text.practice}:</span>
            {stage.topics.map((topic) => (
              <MemberLink key={topic.href} href={topic.href} className="inline-flex min-h-6 items-center font-semibold text-primary underline-offset-4 hover:underline">
                {topic.title}
              </MemberLink>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

// Thẻ chủ đề: tên, số bài và phút đọc, vạch tiến độ, bài chưa đọc đầu tiên là link chính; chân thẻ là link câu hỏi / bài tập /
// mô phỏng sẵn có và nút mở danh sách bài (bài Pro có ổ khoá nhỏ).
function TopicCard({ locale, text, group, showProgress, isRead, nextSlug }: { locale: Locale; text: Text; group: PathGroup; showProgress: boolean; isRead: (slug: string) => boolean; nextSlug?: string }) {
  const [isOpen, setOpen] = useState(false);
  const stats = groupProgress(group, isRead);
  const hasPathNext = Boolean(nextSlug) && group.posts.some((post) => post.slug === nextSlug);
  const listId = `topic-${group.posts[0].slug}`;
  const links = [
    { link: group.questions, Icon: MessageCircleQuestion, label: text.questions },
    { link: group.exercises, Icon: Hammer, label: text.exercises },
    { link: group.simulations, Icon: Play, label: text.simulations },
  ].filter((item): item is { link: NodeLink; Icon: typeof Play; label: (count: number) => string } => Boolean(item.link));

  return (
    <li className={cn("flex flex-col border bg-card", hasPathNext ? "border-primary" : "border-border")}>
      <div className="px-4 pt-4">
        <h3 className="text-item text-foreground">{group.title}</h3>
        <p className="mt-1 flex gap-4 text-meta text-muted-foreground tabular-nums">
          <span>{showProgress ? text.count(stats.read, stats.total) : text.posts(stats.total)}</span>
          <span>{text.minutesTotal(stats.minutes)}</span>
        </p>
        {showProgress && (
          <span className="mt-3 block h-1 bg-border" aria-hidden="true">
            <span className="block h-full bg-primary" style={{ width: `${(stats.read / stats.total) * 100}%` }} />
          </span>
        )}
      </div>

      {stats.next ? (
        <MemberLink href={localePath(locale, `/posts/${stats.next.slug}/`)} className="group/next mx-4 mt-3 flex items-start gap-3 border-t border-border py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-label text-primary">{showProgress ? text.next : text.firstPost}</span>
            <span className="mt-0.5 line-clamp-2 text-ui font-medium text-foreground group-hover/next:text-primary">
              {stats.next.title}
              {stats.next.locked && <Lock className="ml-1.5 inline size-3 -translate-y-px text-muted-foreground" aria-label={text.pro} />}
            </span>
          </span>
          <ArrowRight className="mt-5 size-4 shrink-0 text-muted-foreground transition-transform group-hover/next:translate-x-0.5 group-hover/next:text-primary motion-reduce:transition-none" aria-hidden="true" />
        </MemberLink>
      ) : (
        <p className="mx-4 mt-3 flex items-center gap-2 border-t border-border py-3 text-ui text-muted-foreground">
          <Check className="size-4 text-signal-ok" strokeWidth={3} aria-hidden="true" />
          {text.topicDone}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2">
        {links.map(({ link, Icon, label }) => (
          <MemberLink key={link.href} href={link.href} className="inline-flex min-h-8 items-center gap-1.5 text-meta text-muted-foreground tabular-nums hover:text-primary">
            <Icon className="size-3.5" aria-hidden="true" />
            {label(link.count)}
          </MemberLink>
        ))}
        <button type="button" onClick={() => setOpen(!isOpen)} aria-expanded={isOpen} aria-controls={listId} className="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-1 text-meta font-medium text-muted-foreground hover:text-primary">
          {isOpen ? text.hidePosts : text.showPosts(stats.total)}
          <ChevronDown className={cn("size-3.5 transition-transform motion-reduce:transition-none", isOpen && "rotate-180")} aria-hidden="true" />
        </button>
      </div>

      <ul id={listId} hidden={!isOpen} className="border-t border-border px-2 py-1.5">
        {group.posts.map((post) => {
          const read = isRead(post.slug);
          return (
            <li key={post.slug}>
              <MemberLink href={localePath(locale, `/posts/${post.slug}/`)} className="group/row flex min-h-10 items-start gap-2.5 px-2 py-2 hover:bg-item-hover">
                {showProgress && (
                  <span className={cn("mt-0.5 flex size-4 shrink-0 items-center justify-center border", read ? "border-primary bg-primary text-primary-foreground" : "border-border-strong")}>
                    {read && <Check className="size-3" strokeWidth={3} />}
                    <span className="sr-only">{read ? text.read : ""}</span>
                  </span>
                )}
                <span className={cn("min-w-0 flex-1 text-ui", read ? "text-muted-foreground" : "text-foreground", "group-hover/row:text-primary")}>
                  {post.title}
                  {post.locked && <Lock className="ml-1.5 inline size-3 -translate-y-px text-muted-foreground" aria-label={text.pro} />}
                </span>
                <span className="shrink-0 text-meta text-muted-foreground tabular-nums">{text.minutes(post.minutes)}</span>
              </MemberLink>
            </li>
          );
        })}
      </ul>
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
