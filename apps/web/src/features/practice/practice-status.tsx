"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { isProUser, useCurrentUser } from "@/features/auth/current-user";
import { fetchExercises, type ExerciseSummary } from "@/features/coderun/api";
import { useHydrated, useProgress } from "@/features/progress/use-progress";
import type { Locale } from "@/lib/i18n";
import type { ExerciseStatus } from "./filters";

// phase: "guest" (không đăng nhập: không có trạng thái), "loading" (đang hỏi phiên hay danh sách), "ready", "error".
type PracticeStatus = { statusOf: (slug: string) => ExerciseStatus | undefined; failed: boolean; ready: boolean; phase: "guest" | "loading" | "ready" | "error"; isPro: boolean; retry: () => void };

const Context = createContext<PracticeStatus | null>(null);

// Trạng thái từng bài Java của thành viên: một lần gọi GET /api/code/exercises (API đọc tiến độ bằng một câu truy vấn),
// gộp với dấu "đã giải" trong kho tiến độ của trình duyệt. Một provider cho cả trang /project/: danh sách bài và cột
// tiến độ dùng chung một lần gọi.
export function PracticeStatusProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const { user, isLoading } = useCurrentUser();
  const [remote, setRemote] = useState<Map<string, ExerciseSummary> | null | "error">(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchExercises(locale)
      .then((list) => alive && setRemote(new Map(list.map((item) => [item.slug, item]))))
      .catch(() => alive && setRemote("error"));
    return () => {
      alive = false;
    };
  }, [locale, user, attempt]);
  const store = useProgress();
  const isHydrated = useHydrated();
  const statusOf = useCallback(
    (slug: string): ExerciseStatus | undefined => {
      if (isHydrated && store.solved?.[slug]) return "done";
      if (!remote || remote === "error") return undefined;
      const item = remote.get(slug);
      if (item?.progress.solved || item?.solved) return "done";
      return item?.progress.attempted ? "attempted" : "todo";
    },
    [isHydrated, remote, store.solved],
  );
  const phase = isLoading ? "loading" : !user ? "guest" : remote === "error" ? "error" : remote ? "ready" : "loading";
  const isPro = isProUser(user);
  const value = useMemo<PracticeStatus>(() => ({ statusOf, failed: remote === "error", ready: remote !== null && remote !== "error", phase, isPro, retry: () => (setRemote(null), setAttempt((n) => n + 1)) }), [statusOf, remote, phase, isPro]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

// Danh sách nằm trong <Suspense> nên được gắn JS sau khi /api/me đã về. Lượt vẽ đầu phải giống HTML của server (đang tải),
// nếu không React báo lệch và dựng lại cả khối.
const SERVER_STATUS: PracticeStatus = { statusOf: () => undefined, failed: false, ready: false, phase: "loading", isPro: false, retry: () => undefined };

export function usePracticeStatus(): PracticeStatus {
  const value = useContext(Context);
  const isHydrated = useHydrated();
  if (!value) throw new Error("usePracticeStatus needs <PracticeStatusProvider>");
  return isHydrated ? value : SERVER_STATUS;
}
