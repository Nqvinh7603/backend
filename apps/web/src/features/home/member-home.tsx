"use client";

import { useEffect, useMemo, useState } from "react";
import { sessionLevel } from "@/features/activation/session-plan";
import { useWelcomeState } from "@/features/activation/use-welcome";
import { isGoal } from "@/features/activation/welcome";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { NextLessonBar } from "@/features/learn/next-lesson-bar";
import type { StageInfo } from "@/features/learn/types";
import { fetchPlan } from "@/features/plan/api";
import type { PlanView } from "@/features/plan/plan";
import { MaxUpgradeCard } from "@/features/pro/max-upgrade-card";
import { OfferCard } from "@/features/pro/offer-card";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { loadJsonList } from "@/lib/load-json";
import { areaOfTopic, type TopicArea } from "./member/areas";
import { buildDeck, toCard, type IndexRow, type Reader } from "./member/deck";
import { ReviewDeck } from "./member/review-deck";
import { MemberShelf } from "./member/shelf";
import { MemberSystem } from "./member/system";
import { TodayLead } from "./member/today-lead";
import type { TodayCatalog } from "./today-task";
import "./member/member.css";

// Trang chủ của thành viên (dựng lại 22/12/2026, chủ dự án: bản cũ "chán", "xấu"): đầu trang là chính chồng thẻ của hôm nay, hệ thống
// dựng từ tiến độ thật, rồi kệ sổ tay. Khung nằm sẵn trong HTML tĩnh (page.tsx bọc hide-for-guests), cỡ cố định, nên không gì bị đẩy khi
// dữ liệu về.
export function MemberHome({ locale, stages, catalog, areas, notebookFrom }: { locale: Locale; stages: StageInfo[]; catalog: TodayCatalog; areas: TopicArea[]; notebookFrom: string | null }) {
  const { user } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const welcome = useWelcomeState(user?.id);
  const plan = usePlan(user?.id);
  const cards = useQuestionIndex(locale, Boolean(user));
  const isPro = isProUser(user);
  const hasMax = Boolean(user && (user.maxQuestions || user.bypass));
  const reader = useMemo<Reader>(() => ({ isPro, hasMax }), [isPro, hasMax]);
  const isKnown = Boolean(user) && isHydrated;
  const deck =
    isKnown && welcome !== undefined && plan !== undefined && cards !== undefined
      ? buildDeck({ locale, store, now, isPro, level: sessionLevel(welcome?.level), goal: isGoal(welcome?.goal) ? welcome.goal : null, plan, catalog }, cards, reader)
      : null;
  const top = deck?.items[0];
  const suggested = top?.type === "question" ? areaOfTopic(areas, top.card.topic)?.id : areas[0]?.id;

  return (
    <div className="mh">
      <NextLessonBar locale={locale} stages={stages} />
      <section className="mh-stage" aria-busy={!deck}>
        <div className="mh-stage-in">
          <TodayLead locale={locale} deck={deck} store={store} now={now} isKnown={isKnown} />
          {deck ? <ReviewDeck locale={locale} areas={areas} items={deck.items} /> : <DeckPlaceholder />}
        </div>
      </section>
      <div className="mh-body">
        <MemberSystem locale={locale} areas={areas} store={store} isReady={isKnown} cards={cards ?? null} reader={reader} suggested={suggested} />
        <MemberShelf locale={locale} from={notebookFrom} hasPlan={Boolean(plan)} />
        {/* Tối đa một lời mời, ở cuối trang; hai thẻ cùng hiện thì chỉ thẻ đầu. */}
        <div className="mt-10 empty:hidden [&>*:not(:first-child)]:hidden">
          {user && <OfferCard locale={locale} />}
          {isPro && <MaxUpgradeCard locale={locale} />}
        </div>
      </div>
    </div>
  );
}

function DeckPlaceholder() {
  return (
    <div className="mh-deck" aria-hidden="true">
      {[2, 1, 0].map((position) => (
        <div key={position} className="mh-card mh-card-wait" data-pos={position}>
          <div className="mh-face" />
        </div>
      ))}
    </div>
  );
}

// Mục lục câu hỏi: undefined = đang tải, null = không tải được.
function useQuestionIndex(locale: Locale, isWanted: boolean) {
  const [rows, setRows] = useState<IndexRow[] | null | undefined>(undefined);
  useEffect(() => {
    if (!isWanted) return;
    let isCancelled = false;
    void loadJsonList<IndexRow>(localePath(locale, "/search/questions/")).then((list) => !isCancelled && setRows(list.length ? list : null));
    return () => {
      isCancelled = true;
    };
  }, [locale, isWanted]);
  return useMemo(() => rows && rows.map(toCard), [rows]);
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
