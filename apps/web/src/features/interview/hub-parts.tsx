"use client";

import { ArrowRight, GalleryHorizontal, Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BandPulse } from "@/components/hub-band";
import { StageTitle } from "@/components/page-stage";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { isDue } from "@/features/progress/leitner";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { questionCardId } from "@/features/progress/question-ids";
import { localePath, type Locale } from "@/lib/i18n";
import { loadJsonList } from "@/lib/load-json";
import { isLearned } from "./deck";
import { interviewStrings } from "./strings";
import "./hub.css";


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

// Cột trái sân khấu trang Phỏng vấn (23/12/2026): tên, một câu, tổng số câu thật lớn, câu tiếp theo và chỗ làm dở. Khách / chưa học:
// câu miễn phí đầu tiên + link tạo tài khoản; thành viên đã học: câu tiếp theo chưa học, rồi tối đa hai việc dở (đến hạn ôn, Trắc nghiệm,
// Lướt nhanh). Mọi ô đổi sau /api/me giữ sẵn cỡ: chỉ chữ đổi. Danh sách câu (~110 KB nếu gửi kèm trang) chỉ tải khi thành viên đã học
// ít nhất một câu, tức lúc khối này cần nó.
type LeadProps = { locale: Locale; title: string; lead: string; total: number; first?: { title: string; href: string } };

const MORE_ROWS = 2;

export function HubLead({ locale, title, lead, total, first }: LeadProps) {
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
  const due = useMemo(() => (user ? Object.values(store.cards ?? {}).filter((schedule) => isDue(schedule, now)).length : 0), [user, store.cards, now]);
  const quizAt = isHydrated && user ? savedIndex("quiz-progress") : 0;
  const skimAt = isHydrated && user ? savedIndex("skim-position") : 0;
  const isReady = !isLoading && isHydrated && (!needsList || questions !== null);
  const pick = isReady ? (needsList && next ? { label: t.next, title: next.title, href: next.href, action: t.resume } : first ? { label: t.first, title: first.title, href: first.href, action: t.read } : null) : null;
  const resumeRows = isReady && user
    ? [
        due > 0 ? { key: "due", label: hub.resume.due(due), href: localePath(locale, "/interview/review/"), icon: Layers } : null,
        quizAt > 0 && quizAt < total ? { key: "quiz", label: hub.resume.quiz(quizAt + 1, total), href: localePath(locale, "/interview/quiz/"), icon: ListChecks } : null,
        skimAt > 0 && skimAt < total ? { key: "skim", label: hub.resume.skim(skimAt + 1, total), href: localePath(locale, "/interview/skim/"), icon: GalleryHorizontal } : null,
      ].filter((row) => row !== null)
    : [];
  const signup = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`;

  return (
    <>
      <div>
        <StageTitle id="interview-title" title={title} />
        <p className="hub-total">
          <span className="ps-big">{total}</span>
          <span className="ps-unit">{t.total}</span>
        </p>
        <p className="ps-text">{lead}</p>
      </div>
      <div className="hub-next">
        <p className="h-5 text-meta text-muted-foreground">{pick ? pick.label : <BandPulse className="h-4 w-32" />}</p>
        <h2 className="hub-next-title">{pick ? pick.title : <BandPulse className="h-6 w-4/5" />}</h2>
        <div className="mt-4 h-12">
          {pick ? (
            <Link href={pick.href} prefetch={false} className="ps-action press">
              {pick.action}
              <ArrowRight className="size-5" aria-hidden="true" />
            </Link>
          ) : (
            <BandPulse className="h-12 w-40" />
          )}
        </div>
        <div className="hub-more">
          {isReady && !user && (
            <Link href={signup} prefetch={false}>
              {hub.guestAction}
            </Link>
          )}
          {resumeRows.slice(0, MORE_ROWS).map(({ key, label, href, icon: Icon }) => (
            <Link key={key} href={href} prefetch={false}>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              {label}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
