"use client";

import { ArrowRight, BookOpen, GalleryHorizontal, Layers, ListChecks, Lock } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { isDue } from "@/features/progress/leitner";
import { useHydrated, useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { isLearned } from "./deck";
import { interviewStrings } from "./strings";

// Trang chủ Phỏng vấn (01/12/2026, chủ dự án: "dễ tiếp cận user"): thay hero căn giữa bằng ba lối vào nói rõ mỗi lối làm gì,
// một dòng cho khách (bao nhiêu câu đọc miễn phí) và dải "Học tiếp" cho người đã học.

type Path = { key: "read" | "skim" | "quiz"; href: string; icon: typeof BookOpen; isMember: boolean };

export function StartPaths({ locale }: { locale: Locale }) {
  const text = interviewStrings(locale).hub.start;
  const { user, isLoading } = useCurrentUser();
  const isGuest = !isLoading && !user;
  const paths: Path[] = [
    { key: "read", href: "#topics", icon: BookOpen, isMember: false },
    { key: "skim", href: localePath(locale, "/interview/skim/"), icon: GalleryHorizontal, isMember: true },
    { key: "quiz", href: localePath(locale, "/interview/quiz/"), icon: ListChecks, isMember: false },
  ];
  return (
    <section aria-labelledby="start-title" className="mt-8">
      <h2 id="start-title" className="text-label text-muted-foreground">
        {text.title}
      </h2>
      <ul className="mt-3 grid gap-4 sm:grid-cols-3">
        {paths.map(({ key, href, icon: Icon, isMember }) => (
          <li key={key} className="min-w-0">
            <Link href={href} prefetch={false} className="group flex h-full flex-col border border-border bg-card p-5 transition-colors hover:border-primary/50">
              <span className="flex size-10 items-center justify-center bg-primary-light text-primary" aria-hidden="true">
                <Icon className="size-5" />
              </span>
              <span className="mt-4 text-item text-foreground group-hover:text-primary">{text[key].title}</span>
              <span className="mt-1.5 text-desc text-muted-foreground">{text[key].body}</span>
              <span className="mt-auto flex items-center justify-between gap-3 pt-4 text-ui font-semibold text-primary">
                {text[key].action}
                {isMember && isGuest ? (
                  <span className="inline-flex items-center gap-1 text-meta font-medium text-muted-foreground">
                    <Lock className="size-3" aria-hidden="true" />
                    {text.member}
                  </span>
                ) : (
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type ResumeQuestion = { id: string; title: string; href: string; access: "free" | "pro" };

function savedIndex(storageKey: string) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "{}")["all:all"];
    const index = Number(typeof value === "object" ? value?.index : value);
    return Number.isInteger(index) && index > 0 ? index : 0;
  } catch {
    return 0;
  }
}

// Khách: một dòng nói rõ phần miễn phí + nút tạo tài khoản. Thành viên đã học: câu tiếp theo chưa học (theo thứ tự học),
// số câu đến hạn ôn hôm nay, vị trí đang dở ở Trắc nghiệm / Lướt nhanh (bộ lọc "tất cả"). Chưa có gì thì không hiện.
export function HubStatus({ locale, questions, free, total }: { locale: Locale; questions: ResumeQuestion[]; free: number; total: number }) {
  const hub = interviewStrings(locale).hub;
  const { user, isLoading } = useCurrentUser();
  const store = useProgress();
  const isHydrated = useHydrated();
  const now = useNow();
  const canReadPro = isProUser(user);
  const next = useMemo(() => questions.find((item) => (canReadPro || item.access === "free") && !isLearned(store.cards, item.id)), [questions, store.cards, canReadPro]);
  const hasStarted = Object.keys(store.cards ?? {}).length > 0;
  const due = useMemo(() => Object.values(store.cards ?? {}).filter((schedule) => isDue(schedule, now)).length, [store.cards, now]);
  const quizAt = isHydrated ? savedIndex("quiz-progress") : 0;
  const skimAt = isHydrated ? savedIndex("skim-position") : 0;

  if (isLoading || !isHydrated) return null;
  if (!user) {
    return (
      <section className="mt-6 flex flex-col gap-3 border border-primary/30 bg-primary-light px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-ui text-foreground">{hub.guest(free)}</p>
        <Button asChild size="sm" className="shrink-0">
          <Link href={`${localePath(locale, "/signup/")}?next=${encodeURIComponent(localePath(locale, "/interview/"))}`} prefetch={false}>
            {hub.guestAction}
          </Link>
        </Button>
      </section>
    );
  }
  if (!hasStarted && !quizAt && !skimAt) return null;

  const rows = [
    hasStarted && next ? { key: "next", label: hub.resume.next, title: next.title, href: next.href, action: hub.resume.go, icon: BookOpen } : null,
    due > 0 ? { key: "due", label: hub.resume.due(due), href: localePath(locale, "/interview/review/"), action: hub.resume.review, icon: Layers } : null,
    quizAt > 0 && quizAt < total ? { key: "quiz", label: hub.resume.quiz(quizAt + 1, total), href: localePath(locale, "/interview/quiz/"), action: hub.resume.go, icon: ListChecks } : null,
    skimAt > 0 && skimAt < total ? { key: "skim", label: hub.resume.skim(skimAt + 1, total), href: localePath(locale, "/interview/skim/"), action: hub.resume.go, icon: GalleryHorizontal } : null,
  ].filter((row) => row !== null);
  if (rows.length === 0) return null;

  return (
    <section aria-labelledby="resume-title" className="mt-8">
      <h2 id="resume-title" className="text-label text-muted-foreground">
        {hub.resume.title}
      </h2>
      <ul className="mt-3 border border-border bg-card">
        {rows.map(({ key, label, title, href, action, icon: Icon }) => (
          <li key={key} className="border-b border-border last:border-b-0">
            <Link href={href} prefetch={false} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-item-hover">
              <Icon className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className={title ? "block text-meta text-muted-foreground" : "block text-ui font-medium text-foreground group-hover:text-primary"}>{label}</span>
                {title && <span className="mt-0.5 block truncate text-ui font-semibold text-foreground group-hover:text-primary">{title}</span>}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-ui font-semibold text-primary">
                {action}
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
