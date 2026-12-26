"use client";

import { GalleryHorizontal, Layers, ListChecks } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BandPulse } from "@/components/hub-band";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { isDue } from "@/features/progress/leitner";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { questionCardId } from "@/features/progress/question-ids";
import { localePath, type Locale } from "@/lib/i18n";
import { loadJsonList } from "@/lib/load-json";
import { isLearned } from "./deck";
import { needsCarry, QUIZ_STORE, readEntries, resumeIndex, SKIM_STORE } from "./practice-store";
import { interviewStrings } from "./strings";
import "./hub.css";


// Một dòng của /search/questions/ (JSON tĩnh, cùng file bảng tìm dùng): câu theo thứ tự học.
type ResumeQuestion = { title: string; href: string; pro?: true; max?: true; extended?: true };

function cardIdOf(href: string) {
  return questionCardId(href.split("/").filter(Boolean).at(-1) ?? "");
}

// Thẻ "câu tiếp theo" ở đầu trang Phỏng vấn (23/12/2026). Khách / chưa học: câu miễn phí đầu tiên + link tạo tài khoản; thành viên đã học: câu tiếp theo chưa học, rồi tối đa hai việc dở (đến hạn ôn, Trắc nghiệm,
// Lướt nhanh). Mọi ô đổi sau /api/me giữ sẵn cỡ: chỉ chữ đổi. Danh sách câu (~110 KB nếu gửi kèm trang) chỉ tải khi thành viên đã học
// ít nhất một câu, tức lúc khối này cần nó.
// practiceTotal: số câu hay hỏi, tức cả bộ của Trắc nghiệm và Lướt nhanh khi chưa lọc.
type NextProps = { locale: Locale; practiceTotal: number; first?: { title: string; href: string } };

const MORE_ROWS = 2;

export function HubNext({ locale, practiceTotal, first }: NextProps) {
  const hub = interviewStrings(locale).hub;
  const t = hub.band;
  const { user, isLoading } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const canReadPro = isProUser(user);
  const hasStarted = Object.keys(store.cards ?? {}).length > 0;
  const [questions, setQuestions] = useState<ResumeQuestion[] | null>(null);
  const isMember = isHydrated && Boolean(user);
  const quizEntries = isMember ? readEntries(QUIZ_STORE) : {};
  const skimEntries = isMember ? readEntries(SKIM_STORE) : {};
  const needsList = isMember && (hasStarted || needsCarry(quizEntries) || needsCarry(skimEntries));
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
  // Cùng luật mở câu với hai màn: Trắc nghiệm tính cả câu Pro Max, Lướt nhanh thì không nếu chưa đọc được.
  const canReadMax = Boolean(user && (user.bypass || user.max || user.maxQuestions));
  const listed = (questions ?? []).map((item) => ({ ...item, id: cardIdOf(item.href) }));
  const quizAt = resumeIndex(quizEntries, listed.filter((item) => canReadPro || !item.pro));
  const skimAt = resumeIndex(skimEntries, listed.filter((item) => !item.pro || (canReadPro && (!item.max || canReadMax))));
  const isReady = !isLoading && isHydrated && (!needsList || questions !== null);
  const pick = isReady ? (hasStarted && user && next ? { label: t.next, title: next.title, href: next.href, action: t.resume } : first ? { label: t.first, title: first.title, href: first.href, action: t.read } : null) : null;
  const resumeRows = isReady && user
    ? [
        due > 0 ? { key: "due", label: hub.resume.due(due), href: localePath(locale, "/interview/review/"), icon: Layers } : null,
        quizAt > 0 && quizAt < practiceTotal ? { key: "quiz", label: hub.resume.quiz(quizAt + 1, practiceTotal), href: localePath(locale, "/interview/quiz/"), icon: ListChecks } : null,
        skimAt > 0 && skimAt < practiceTotal ? { key: "skim", label: hub.resume.skim(skimAt + 1, practiceTotal), href: localePath(locale, "/interview/skim/"), icon: GalleryHorizontal } : null,
      ].filter((row) => row !== null)
    : [];
  const signup = `${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`;

  return (
    <div className="hub-next ps-card">
      <p className="h-5 text-meta text-muted-foreground">{pick ? pick.label : <BandPulse className="h-4 w-32" />}</p>
      <h2 className="hub-next-title">{pick ? pick.title : <BandPulse className="h-6 w-4/5" />}</h2>
      <div className="hub-next-actions">
        {pick ? (
          <Link href={pick.href} prefetch={false} className="ps-action press">
            {pick.action}
          </Link>
        ) : (
          <BandPulse className="h-12 w-40" />
        )}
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
    </div>
  );
}
