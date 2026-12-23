"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fetchPlan, savePlan } from "@/features/plan/api";
import type { PlanView } from "@/features/plan/plan";
import { localePath, type Locale } from "@/lib/i18n";
import { reportJd } from "./events";
import type { Schedule } from "./schedule";
import type { JdLink } from "./share-link";

// API nhận tối đa 20 chủ đề (StudyPlanRules.MAX_FOCUS_TOPICS); danh sách câu vẫn đi đủ.
const MAX_TOPICS = 20;

// Lưu lịch vào tài khoản (PUT /me/plan) rồi mở /me/plan/. Đang có lịch khác chưa tới ngày phỏng vấn thì hỏi trước khi thay. Người vừa
// đăng ký quay lại bằng link có save=1: tự lưu một lần, không phải bấm lại.
export function useSavePlan({ locale, link, schedule, today, isMember, stopSaving }: { locale: Locale; link: JdLink | null; schedule: Schedule | null; today: string; isMember: boolean; stopSaving: () => void }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const [existing, setExisting] = useState<PlanView | null>(null);

  async function save(isReplacing = false) {
    if (!link || !schedule || schedule.total === 0) return;
    setState("saving");
    setExisting(null);
    try {
      const current = isReplacing ? null : await fetchPlan();
      if (current && current.total > 0 && current.interviewDate > today) {
        setExisting(current);
        setState("idle");
        return;
      }
      await savePlan({ interviewDate: link.date, level: link.level, topics: [...new Set(schedule.questions.map((question) => question.topic))].slice(0, MAX_TOPICS), questions: schedule.questions.map((question) => question.slug) });
      reportJd("jd_saved", true);
      router.push(localePath(locale, "/me/plan/"));
    } catch {
      setState("error");
    }
  }

  const isWaiting = Boolean(link?.isSaving && isMember && schedule);
  const saveOnce = useRef<() => void>(() => undefined);
  useEffect(() => {
    saveOnce.current = () => {
      stopSaving();
      void save();
    };
  });
  useEffect(() => {
    if (isWaiting) saveOnce.current();
  }, [isWaiting]);

  return { state, existing, save, dismiss: () => setExisting(null) };
}
