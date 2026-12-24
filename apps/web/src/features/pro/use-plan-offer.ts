"use client";

import { useEffect, useState } from "react";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { parseDeals, runningDeals, withDeals, type AutoDeal } from "./auto-deal";
import { effectivePrice, type ProPlan } from "./types";

// Giá phải trả hôm nay của một gói, cho lời mời nằm ngoài trang giá (lịch ôn từ JD, /me/plan/): đã tính ưu đãi server tự áp nên
// đúng bằng số tiền ở mã QR. Chưa có câu trả lời, lỗi mạng hay gói đang tắt: null, chỗ dùng tự có câu không ghi giá.
export type PlanOffer = { price: number; regular: number; until: string | null };

export function offerOf(body: { plans?: ProPlan[]; deals?: unknown } | null, code: string, now: number): PlanOffer | null {
  const plan = withDeals(body?.plans ?? [], runningDeals(parseDeals(body?.deals), now)).find((item) => item.code === code);
  if (!plan) return null;
  const { price, regular } = effectivePrice(plan, now);
  const promo = plan.promo;
  return { price, regular, until: price < regular ? (promo?.until ?? promo?.endsAt ?? null) : null };
}

// "27/12" theo giờ Việt Nam: mọi ưu đãi hết lúc 23:59 giờ này.
export function offerEnd(offer: PlanOffer): string | null {
  if (!offer.until) return null;
  const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }).formatToParts(new Date(offer.until));
  return `${parts.find((part) => part.type === "day")?.value}/${parts.find((part) => part.type === "month")?.value}`;
}

export function usePlanOffer(locale: Locale, code: string, enabled: boolean): PlanOffer | null {
  const [offer, setOffer] = useState<PlanOffer | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<{ plans?: ProPlan[]; deals?: unknown }>(`/pro/plans?locale=${locale}`)
      .then((body) => !isCancelled && setOffer(offerOf(body, code, Date.now())))
      .catch(() => undefined);
    return () => {
      isCancelled = true;
    };
  }, [enabled, locale, code]);
  return enabled ? offer : null;
}

// Giá server đang tự áp cho người này (GET /api/pro/plans → deals). null: chưa biết, chỗ dùng khoan ghi giá; lỗi mạng: không có ưu đãi.
export function useAutoDeals(locale: Locale, enabled: boolean): AutoDeal[] | null {
  const [deals, setDeals] = useState<AutoDeal[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let isCancelled = false;
    api<{ deals?: unknown }>(`/pro/plans?locale=${locale}`)
      .then((body) => !isCancelled && setDeals(runningDeals(parseDeals(body?.deals), Date.now())))
      .catch(() => !isCancelled && setDeals([]));
    return () => {
      isCancelled = true;
    };
  }, [enabled, locale]);
  return enabled ? deals : null;
}
