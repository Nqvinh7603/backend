"use client";

import { ArrowRight, CalendarCheck, Check, Code2, Flame, Puzzle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { sessionLevel } from "@/features/activation/session-plan";
import { useWelcomeState } from "@/features/activation/use-welcome";
import { isGoal } from "@/features/activation/welcome";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { challengePath } from "@/features/challenge/challenge";
import { fetchPlan } from "@/features/plan/api";
import type { PlanView } from "@/features/plan/plan";
import { MaxUpgradeCard } from "@/features/pro/max-upgrade-card";
import { OfferCard } from "@/features/pro/offer-card";
import { dayLog, streak } from "@/features/progress/store";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { SystemLocator } from "@/features/system-map/locator";
import { TOPIC_PARTS } from "@/features/system-map/topology";
import { localePath, type Locale } from "@/lib/i18n";
import { MemberTopics, type TopicArea } from "./member-topics";
import { NotebookCard } from "./notebook-card";
import { taskCopy, todayCardStrings } from "./today-strings";
import { dueTomorrow, learnedCount, todayView, type TodayCatalog, type TodayTask } from "./today-task";

// Trang chủ của thành viên (22/12/2026): một thẻ "Việc hôm nay" với đúng một nút, một dòng tiến độ, một hàng việc khác, rồi tối đa
// một lời mời. Phần cũ (danh sách Bắt đầu, bảng ba việc) ở trang Tiến độ. Khung nằm sẵn trong HTML tĩnh (page.tsx bọc hide-for-guests),
// cao bằng thẻ thật, nên không gì bị đẩy khi dữ liệu về.
export function MemberHome({ locale, catalog, areas, notebookFrom }: { locale: Locale; catalog: TodayCatalog; areas: TopicArea[]; notebookFrom: string | null }) {
  const text = todayCardStrings(locale);
  const { user } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const welcome = useWelcomeState(user?.id);
  const plan = usePlan(user?.id);
  const isReady = Boolean(user) && isHydrated && welcome !== undefined && plan !== undefined;
  const view = isReady
    ? todayView({ locale, store, now, isPro: isProUser(user), level: sessionLevel(welcome?.level), goal: isGoal(welcome?.goal) ? welcome.goal : null, plan: plan ?? null, catalog })
    : null;

  return (
    <div>
      <h1 className="text-title-sm text-foreground sm:text-title">{text.heading}</h1>
      <div className="mt-5 grid grid-cols-1 gap-6 min-[75rem]:grid-cols-[minmax(0,1fr)_19rem]">
        <section aria-busy={!view} className="flex min-h-[18.75rem] flex-col border border-primary bg-card p-5 sm:min-h-[16.5rem] sm:p-8">
          {view ? <TaskBody locale={locale} areas={areas} task={view.task} isDone={view.state === "done"} tomorrow={dueTomorrow(store, now)} /> : <TaskSkeleton />}
        </section>
        <NotebookCard locale={locale} from={notebookFrom} className="max-[75rem]:hidden" />
      </div>
      <section aria-label={text.progressLabel} className="mt-4 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-1 text-ui text-muted-foreground tabular-nums">
        {/* Điện thoại: các con số một hàng riêng, link hàng dưới, để số dài ngắn không đổi chiều cao. */}
        <div className="flex min-h-6 flex-wrap items-center gap-x-4 max-sm:w-full max-sm:gap-x-3">
          {isHydrated && user ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap text-foreground">
                <Flame className="size-4 text-brand-accent" aria-hidden="true" />
                {text.streak(streak(store, now))}
              </span>
              <span className="whitespace-nowrap">{text.learned(learnedCount(store))}</span>
              <span className="whitespace-nowrap">{text.today(dayLog(store, 0, now).cards)}</span>
            </>
          ) : (
            <Skeleton className="h-4 w-56" />
          )}
        </div>
        <Link href={localePath(locale, "/me/")} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
          {text.seeProgress}
        </Link>
      </section>
      <nav aria-label={text.also} className="mt-4 border-y border-border">
        <ul className="grid divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <AlsoLink href={localePath(locale, "/me/plan/")} icon={CalendarCheck} label={plan ? text.planOpen : text.planNew} />
          <AlsoLink href={challengePath(locale)} icon={Puzzle} label={text.challenge} />
          <AlsoLink href={localePath(locale, "/practice/")} icon={Code2} label={text.practice} />
        </ul>
      </nav>
      {/* Màn hẹp: sổ tay đứng sau việc hôm nay và các việc khác, không chen vào giữa. */}
      <NotebookCard locale={locale} from={notebookFrom} className="mt-6 min-[75rem]:hidden" />
      <MemberTopics locale={locale} areas={areas} />
      {/* Tối đa một lời mời, luôn dưới việc hôm nay. Chỗ trống giữ sẵn để chân trang không bị đẩy; hai thẻ cùng hiện thì chỉ thẻ đầu. */}
      <div className="mt-10 min-h-40 [&>*:not(:first-child)]:hidden">
        {user && <OfferCard locale={locale} />}
        {user && isProUser(user) && <MaxUpgradeCard locale={locale} />}
      </div>
    </div>
  );
}

function TaskBody({ locale, areas, task, isDone, tomorrow }: { locale: Locale; areas: TopicArea[]; task: TodayTask; isDone: boolean; tomorrow: number }) {
  const text = todayCardStrings(locale);
  const copy = taskCopy(locale, task);
  const href = task.kind === "review" ? localePath(locale, "/interview/review/") : task.kind === "roadmap" ? localePath(locale, "/roadmap/") : task.href;
  // Câu hỏi: chủ đề đọc từ đường dẫn, để ký hiệu bản đồ chỉ đúng chỗ của câu.
  const topicId = task.kind === "question" ? task.href.split("/").filter(Boolean).at(-2) : undefined;
  const topic = areas.flatMap((area) => area.topics).find((item) => item.id === topicId);
  return (
    <>
      {topic && !isDone && (
        <p className="mb-4 flex items-center gap-4 text-meta font-medium text-foreground">
          <SystemLocator parts={TOPIC_PARTS[topic.id] ?? []} />
          {topic.title}
        </p>
      )}
      {isDone ? (
        <>
          <h2 className="flex items-center gap-2.5 text-subhead text-foreground">
            <Check className="size-5 shrink-0 text-success" aria-hidden="true" />
            {text.done}
          </h2>
          <p className="mt-1 text-lead text-muted-foreground tabular-nums">{text.tomorrow(tomorrow)}</p>
          <p className="mt-4 line-clamp-2 text-ui text-muted-foreground">
            {text.more} <span className="font-medium text-foreground wrap-anywhere">{copy.title}</span>
          </p>
        </>
      ) : (
        <>
          <h2 className="line-clamp-3 max-w-[40rem] text-subhead text-balance text-foreground wrap-anywhere sm:line-clamp-2 sm:text-title-sm">{copy.title}</h2>
          <p className="mt-2 text-lead text-muted-foreground tabular-nums">{copy.note}</p>
        </>
      )}
      <div className="mt-auto pt-5">
        <Button asChild size="lg" variant={isDone ? "outline" : "default"} className="max-sm:w-full">
          <Link href={href} prefetch={false}>
            {copy.action}
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </>
  );
}

function TaskSkeleton() {
  return (
    <>
      <Skeleton className="mt-1 h-5 w-3/4 max-w-md" />
      <Skeleton className="mt-4 h-4 w-1/2 max-w-xs" />
      <div className="mt-auto pt-5">
        <Skeleton className="h-11 w-40 max-sm:w-full" />
      </div>
    </>
  );
}

function AlsoLink({ href, icon: Icon, label }: { href: string; icon: typeof Puzzle; label: string }) {
  return (
    <li className="min-w-0">
      <Link href={href} prefetch={false} className="group flex min-h-14 items-center gap-3 px-1 py-3 text-ui font-medium text-foreground transition-colors hover:bg-item-hover sm:px-4">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="min-w-0 flex-1">{label}</span>
        <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

// Lộ trình ôn của thành viên: undefined = đang hỏi, null = chưa lập hoặc không tải được.
function usePlan(userId: number | undefined) {
  const [state, setState] = useState<{ userId: number; plan: PlanView | null } | null>(null);
  useEffect(() => {
    if (userId === undefined) return;
    let isCancelled = false;
    fetchPlan()
      .catch(() => null)
      .then((plan) => !isCancelled && setState({ userId, plan }));
    return () => {
      isCancelled = true;
    };
  }, [userId]);
  return state && state.userId === userId ? state.plan : undefined;
}
