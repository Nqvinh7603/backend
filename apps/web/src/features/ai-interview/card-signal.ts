"use client";

import { useSyncExternalStore } from "react";

// Khung "Thử AI chấm câu này" báo cho Otto (khung app) rằng trang đang có ô gõ sẵn sàng, chưa ai đụng tới: Otto mới gợi ý
// "Thử để AI chấm câu bạn vừa đọc?" và bấm vào thì cuộn tới khung, đặt con trỏ vào ô gõ.
export const AI_CARD_ID = "ai-grade-card";

let ready = false;
const listeners = new Set<() => void>();

export function setAiCardReady(value: boolean) {
  if (ready === value) return;
  ready = value;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useAiCardReady() {
  return useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
}

export function focusAiCard() {
  const card = document.getElementById(AI_CARD_ID);
  if (!card) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  card.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  card.querySelector("textarea")?.focus({ preventScroll: true });
}
