"use client";

import { ArrowRight, GalleryHorizontal, Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BandPanel, BandPulse, BandRow, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { isDue } from "@/features/progress/leitner";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { questionCardId } from "@/features/progress/question-ids";
import { localePath, type Locale } from "@/lib/i18n";
import { loadJsonList } from "@/lib/load-json";
import { isLearned, type QuestionLevel } from "./deck";
import { interviewStrings } from "./strings";


// Một dòng của /search/questions/ (JSON tĩnh, cùng file bảng tìm dùng): câu theo thứ tự học.
type ResumeQuestion = { title: string; href: string; pro?: true };

function cardIdOf(href: string) {
  return questionCardId(href.split("/").filter(Boolean).at(-1) ?? "");
}

function savedIndex(storageKey: string) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}")["all:all"];
    const index = Number(typeof value === "object" ? value?.index : value);
    return Number.isInteger(index) && index > 0 ? index : 0;
  } catch {
    return 0;
  }
}

// Dải navy đầu trang Phỏng vấn (14/12/2026, cùng ngôn ngữ trang Bài tập): tên, một câu, 3 con số thật (số câu, số chủ đề,
// số câu miễn phí), khối "câu tiếp theo" và khung bên phải. Khách / chưa học: câu miễn phí đầu tiên + nút tạo tài khoản;
// thành viên đã học: câu tiếp theo chưa học + số câu đến hạn ôn. Khung bên phải: các câu miễn phí Junior theo thứ tự học,
// hoặc "Đang dở" (đến hạn ôn, Trắc nghiệm / Lướt nhanh đang dở) khi có. Mọi ô đổi sau /api/me giữ sẵn cỡ: chỉ chữ đổi.
// Danh sách câu (~110 KB nếu gửi kèm trang) chỉ tải khi thành viên đã học ít nhất một câu, tức lúc khối này cần nó.
export type StarterQuestion = { title: string; href: string; level: QuestionLevel };
type BandProps = { locale: Locale; title: string; lead: string; free: number; total: number; topics: number; starters: StarterQuestion[]; levels: Record<QuestionLevel, string> };

const PANEL_ROWS = 6;

export function InterviewBand({ locale, title, lead, free, total, topics, starters, levels }: BandProps) {
  const hub = interviewStrings(locale).hub;
  const t = hub.band;
  const { user, isLoading } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const canReadPro = isProUser(user);
  const hasStarted = Object.keys(store.cards ?? {}).length > 0;
  const [questions, setQuestions] = useState<ResumeQuestion[] | null>(null);
  const needsList = Boolean(user) && hasStarted;
  useEffect(() => {
    if (!needsList) return;
    let isCancelled = false;
    void loadJsonList<ResumeQuestion>(localePath(locale, "/search/questions/")).then((list) => {
      if (!isCancelled) setQuestions(list);
    });
    return () => {
      isCancelled = true;
    };
  }, [needsList, locale]);
  const next = useMemo(() => questions?.find((item) => (canReadPro || !item.pro) && !isLearned(store.cards, cardIdOf(item.href))), [questions, store.cards, canReadPro]);
  // Câu chưa học tiếp theo (sau câu ở khối "Học tiếp"): lấp phần còn trống của khung "Đang dở" để khung không trống trơn khi chỉ có 1–2 việc dở (14/12).
  const upcoming = useMemo(
    () => (questions ?? []).filter((item) => (canReadPro || !item.pro) && item.href !== next?.href && !isLearned(store.cards, cardIdOf(item.href))).slice(0, PANEL_ROWS),
    [questions, store.cards, canReadPro, next],
  );
  const due = useMemo(() => (user ? Object.values(store.cards ?? {}).filter((schedule) => isDue(schedule, now)).length : 0), [user, store.cards, now]);
  const quizAt = isHydrated && user ? savedIndex("quiz-progress") : 0;
  const skimAt = isHydrated && user ? savedIndex("skim-position") : 0;
  const isReady = !isLoading && isHydrated && (!needsList || questions !== null);
  const first = starters[0];
  const pick = isReady ? (needsList && next ? { label: t.next, title: next.title, href: next.href, action: t.resume } : first ? { label: t.first, title: first.title, href: first.href, action: t.read } : null) : null;
  const resumeRows = isReady && user
    ? [
        due > 0 ? { key: "due", label: hub.resume.due(due), href: localePath(locale, "/interview/review/"), action: hub.resume.review, icon: Layers } : null,
        quizAt > 0 && quizAt < total ? { key: "quiz", label: hub.resume.quiz(quizAt + 1, total), href: localePath(locale, "/interview/quiz/"), action: hub.resume.go, icon: ListChecks } : null,
        skimAt > 0 && skimAt < total ? { key: "skim", label: hub.resume.skim(skimAt + 1, total), href: localePath(locale, "/interview/skim/"), action: hub.resume.go, icon: GalleryHorizontal } : null,
      ].filter((row) => row !== null)
    : [];
  const signup = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`;

  return (
    <HubBand
      labelledBy="interview-title"
      panel={
        <BandPanel
          tab={resumeRows.length ? t.resumeTab : t.starter}
          label={resumeRows.length ? undefined : t.starterLabel}
          footer={
            <Link href={localePath(locale, "/roadmap/")} prefetch={false} className="inline-flex items-center gap-1 font-semibold text-foreground underline-offset-4 hover:underline">
              {t.roadmap}
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {/* Thân khung cao cố định (6 dòng): đổi từ danh sách câu sang "Đang dở" không đổi cỡ. Dải hẹp: 3 dòng. */}
          <ul className="h-30 overflow-hidden @min-[40rem]:h-60">
            {resumeRows.length
              ? [
                  ...resumeRows.map(({ key, label, href, action, icon: Icon }) => (
                    <BandRow key={key} href={href} lead={<Icon className="size-3.5" aria-hidden="true" />} meta={action}>
                      {label}
                    </BandRow>
                  )),
                  ...upcoming.slice(0, Math.max(0, PANEL_ROWS - resumeRows.length)).map((item) => (
                    <BandRow key={item.href} href={item.href} lead={<span className="size-1.5 bg-primary" />} meta={t.upNext}>
                      {item.title}
                    </BandRow>
                  )),
                ]
              : starters.slice(1, PANEL_ROWS + 1).map((item) => (
                  <BandRow key={item.href} href={item.href} lead={<span className="size-1.5 bg-success" />} meta={levels[item.level]}>
                    {item.title}
                  </BandRow>
                ))}
          </ul>
        </BandPanel>
      }
    >
      <BandTitle id="interview-title" title={title} lead={lead} />
      <BandStats>
        <BandStat label={t.total}>{total}</BandStat>
        <BandStat label={t.topics}>{topics}</BandStat>
        <BandStat label={t.free}>{free}</BandStat>
      </BandStats>
      <div className="mt-6">
        <p className="h-5 text-meta text-muted-foreground">{pick ? pick.label : <BandPulse className="h-4 w-32" />}</p>
        <h2 className="mt-1 line-clamp-2 min-h-14 text-subhead text-balance text-foreground wrap-anywhere">{pick ? pick.title : <BandPulse className="h-6 w-4/5" />}</h2>
        <div className="mt-3 flex min-h-10 flex-wrap items-center gap-x-5 gap-y-3">
          {pick ? (
            <Button asChild className="press">
              <Link href={pick.href} prefetch={false}>
                {pick.action}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <BandPulse className="h-10 w-32" />
          )}
          {isReady && !user && (
            <Link href={signup} prefetch={false} className="inline-flex min-h-6 items-center text-ui font-semibold text-foreground underline decoration-border-strong underline-offset-4 hover:decoration-foreground">
              {hub.guestAction}
            </Link>
          )}
        </div>
      </div>
    </HubBand>
  );
}
