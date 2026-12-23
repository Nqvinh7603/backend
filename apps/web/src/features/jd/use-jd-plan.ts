"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { addDays, vietnamToday, type TargetLevel } from "@/features/plan/plan";
import type { Locale } from "@/lib/i18n";
import { MAX_JD_LENGTH, readJd, type JdReading } from "./read-jd";
import { buildSchedule, DEFAULT_DAYS, loadJdQuestions, wantedFrom, type JdQuestionMap, type Schedule, type Wanted } from "./schedule";
import { daysUntil, planQuery, readLink, type JdLink } from "./share-link";

// Lịch đang xem nằm ngay trên thanh địa chỉ (chỉ mã kỹ năng, cấp độ, ngày): tải lại trang, bấm Quay lại sau khi đọc một câu, hay
// chép địa chỉ gửi bạn bè đều ra đúng lịch. Chữ của JD thì giữ ở sessionStorage của tab này, đóng tab là mất.

const TEXT_KEY = "jd-text";
const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function storedText() {
  try {
    return sessionStorage.getItem(TEXT_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeText(value: string) {
  try {
    if (value) sessionStorage.setItem(TEXT_KEY, value);
    else sessionStorage.removeItem(TEXT_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: JD chỉ sống trong trang này.
  }
}

export type JdPlan = {
  // Rỗng khi đang dựng trang ở server.
  today: string;
  text: string;
  setText: (value: string) => void;
  reading: JdReading | null;
  link: JdLink | null;
  days: number;
  schedule: Schedule | null;
  change: (next: Partial<Omit<JdLink, "isSaving">>) => void;
  // Đã bắt đầu lưu (link quay lại sau đăng ký): bỏ save=1 khỏi địa chỉ để tải lại trang không lưu lần nữa.
  stopSaving: () => void;
  open: (text: string, reading: JdReading) => void;
  clear: () => void;
};

export function useJdPlan(locale: Locale): JdPlan {
  const search = useSyncExternalStore(subscribe, () => window.location.search, () => "");
  const today = useSyncExternalStore(subscribe, () => vietnamToday(new Date()), () => "");
  const stored = useSyncExternalStore(subscribe, storedText, () => "");
  const [typed, setTyped] = useState<string | null>(null);
  const [map, setMap] = useState<JdQuestionMap | null>(null);
  const text = typed ?? stored;

  const link = useMemo(() => (today ? readLink(search, today) : null), [search, today]);
  const needsMap = Boolean(link) && !map;
  useEffect(() => {
    if (!needsMap) return;
    let isCancelled = false;
    void loadJdQuestions().then((value) => !isCancelled && setMap(value));
    return () => {
      isCancelled = true;
    };
  }, [needsMap]);

  const reading = useMemo(() => {
    const result = text.trim() ? readJd(text) : null;
    return result && result.skills.length > 0 ? result : null;
  }, [text]);
  const days = link ? daysUntil(link.date, today) : 0;
  const schedule = useMemo(() => (map && link ? buildSchedule(map, link.wanted, { level: link.level, days, today, locale }) : null), [map, link, days, today, locale]);

  function show(plan: { wanted: readonly Wanted[]; level: TargetLevel; date: string } | null) {
    const query = plan && plan.wanted.length > 0 ? planQuery(plan) : "";
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    listeners.forEach((listener) => listener());
  }

  const current = link ?? { wanted: [], level: "middle" as const, date: today && addDays(today, DEFAULT_DAYS) };
  return {
    today,
    text,
    setText: (value) => setTyped(value.slice(0, MAX_JD_LENGTH)),
    reading,
    link,
    days,
    schedule,
    change: (next) => show({ ...current, ...next }),
    stopSaving: () => link && show(link),
    open: (value, result) => {
      setTyped(value);
      storeText(value);
      show({ ...current, wanted: wantedFrom(result.skills), level: result.level });
    },
    clear: () => {
      setTyped("");
      storeText("");
      show(null);
    },
  };
}
