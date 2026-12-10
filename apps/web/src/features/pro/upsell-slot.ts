"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { vietnamDate } from "./protected-answer";

// Trần bảng mời Pro (09/12/2026; 29 thành viên thấy ~50 lần mỗi người trong 10 ngày). Trước khi vẽ một bảng mời, hỏi API
// (POST /api/upsell, đếm upsell_shown ở server, chỉ khi bảng thật sự vẽ):
//   proactive false  khoá trên nội dung Pro người dùng TỰ mở (trang câu pro, bài pro, nút chạy code, chấm SQL…): luôn hiện,
//                    và đánh dấu "đã tự mở Pro" (hết 3 ngày yên lặng)
//   proactive true   bảng mời người dùng không hỏi (thẻ ưu đãi ở Hôm nay, thẻ Pro trong bộ Ôn lại / Phỏng vấn thử):
//                    không có trong 3 ngày đầu (trừ khi đã tự mở Pro), sau đó tối đa MỘT chỗ mỗi ngày (giờ Việt Nam), mọi máy
// Kết quả nhớ trong trang (và sessionStorage cho bảng chủ động) để chuyển trang không hỏi lại. Lỗi mạng: khoá vẫn hiện,
// bảng chủ động thì không (không chắc thì im lặng).
export type UpsellAsk = (surface: string, proactive: boolean) => Promise<boolean>;

const defaultAsk: UpsellAsk = (surface, proactive) => api<{ allowed?: boolean }>("/upsell", { method: "POST", body: { surface, proactive } }).then((answer) => answer?.allowed === true);

const STORAGE_KEY = "sr-upsell";
const memory = new Map<string, Promise<boolean>>();

export function upsellKey(userId: number, day: string, surface: string, proactive: boolean) {
  return `${userId}:${day}:${surface}:${proactive ? "p" : "g"}`;
}

function readStored(key: string): boolean | undefined {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>;
    return typeof stored[key] === "boolean" ? stored[key] : undefined;
  } catch {
    return undefined;
  }
}

function store(key: string, allowed: boolean) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>;
    // Chỉ giữ hôm nay: khoá cũ (ngày khác) bỏ đi để kho không phình.
    const day = key.split(":")[1];
    const kept = Object.fromEntries(Object.entries(stored).filter(([item]) => item.split(":")[1] === day));
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...kept, [key]: allowed }));
  } catch {
    // Trình duyệt chặn lưu trữ: chỉ tốn thêm một lần hỏi khi tải lại trang.
  }
}

// Hỏi một lần cho mỗi (thành viên, ngày, chỗ, loại) trong trang.
export function claimUpsell(userId: number, surface: string, proactive: boolean, ask: UpsellAsk = defaultAsk, day = vietnamDate()): Promise<boolean> {
  const key = upsellKey(userId, day, surface, proactive);
  const cached = memory.get(key);
  if (cached) return cached;
  const stored = proactive ? readStored(key) : undefined;
  const pending =
    stored !== undefined
      ? Promise.resolve(stored)
      : ask(surface, proactive)
          .then((allowed) => {
            if (proactive) store(key, allowed);
            return allowed;
          })
          .catch(() => !proactive);
  memory.set(key, pending);
  return pending;
}

// Cho test: quên mọi câu trả lời đã nhớ trong trang.
export function resetUpsellMemory() {
  memory.clear();
}

// true: vẽ bảng mời; false: không (bảng chủ động bị trần chặn); undefined: đang hỏi. Khách (chưa đăng nhập): luôn true,
// vì cổng khách do proxy đếm và bảng khách là lời mời đăng ký, không phải trần của thành viên.
export function useUpsellSlot(surface: string, { proactive, enabled = true }: { proactive: boolean; enabled?: boolean }): boolean | undefined {
  const { user, isLoading } = useCurrentUser();
  const userId = user?.id;
  const [answer, setAnswer] = useState<{ key: string; allowed: boolean } | null>(null);
  const key = userId === undefined ? null : upsellKey(userId, vietnamDate(), surface, proactive);
  useEffect(() => {
    if (!enabled || userId === undefined || !key) return;
    let isCancelled = false;
    void claimUpsell(userId, surface, proactive).then((allowed) => {
      if (!isCancelled) setAnswer({ key, allowed });
    });
    return () => {
      isCancelled = true;
    };
  }, [enabled, userId, surface, proactive, key]);
  if (!enabled) return false;
  if (isLoading) return undefined;
  if (userId === undefined) return true;
  return answer?.key === key ? answer.allowed : undefined;
}
