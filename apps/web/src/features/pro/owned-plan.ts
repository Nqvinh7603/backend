// Người đang có gói mở trang giá hay trang thanh toán (26/12/2026): mỗi tầng nói rõ đang có tới ngày nào và mua thêm thì cộng
// từ ngày nào. Phần thuần; ngày lấy từ GET /api/pro/status, cùng quy tắc nối tiếp với API (AccessTimeline).
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";
import { proEndAfter } from "./checkout-flow";
import { formatDay } from "./max";
import { isLifetime, isMaxPlan, type ProPlan, type ProStatus } from "./types";

type Status = Pick<ProStatus, "bypass" | "entitlement" | "lifetime" | "max">;

// owned: đang dùng tầng này do mua (thẻ mờ đi, nút thành "Gia hạn"). gifted: đang dùng nhưng là quà hay dùng thử, thẻ không mờ.
// queued: có Max đang chạy, mua Pro thì nối sau. lifetime: không cần mua nữa. until: hết hạn; from: phần mua thêm bắt đầu.
export type OwnedPlan = { state: "owned" | "gifted" | "queued"; until: string; from: string } | { state: "lifetime" };

export function ownedPlan(status: Status | null, tier: "PRO" | "MAX", now: number): OwnedPlan | null {
  if (!status || status.bypass) return null;
  const running = (end: string | null | undefined): end is string => !!end && Date.parse(end) > now;
  const max = running(status.max?.until) ? status.max!.until : null;
  if (tier === "MAX") return max ? { state: "owned", until: max, from: max } : null;
  if (status.lifetime) return { state: "lifetime" };
  const end = status.entitlement?.expiresAt;
  if (!running(end)) return null;
  if (max) return { state: "queued", until: max, from: end };
  return { state: status.entitlement!.source === "PAYMENT" ? "owned" : "gifted", until: end, from: end };
}

export function ownedStrings(locale: Locale) {
  return locale === "vi"
    ? {
        until: (day: string) => `Đang dùng tới hết ${day}.`,
        gifted: (day: string) => `Pro được tặng, dùng tới hết ${day}.`,
        inMax: "Đã gồm trong Pro Max của bạn.",
        from: (day: string) => `Mua thêm thì cộng tiếp từ ${day}.`,
        range: (from: string, to: string) => `Cộng tiếp từ ${from}, dùng tới hết ${to}`,
        renew: (name: string) => `Gia hạn ${name}`,
        more: (name: string) => `Mua thêm ${name}`,
        lifetime: "Bạn đã có Pro trọn đời.",
      }
    : {
        until: (day: string) => `Active through ${day}.`,
        gifted: (day: string) => `Gifted Pro, active through ${day}.`,
        inMax: "Included in your Pro Max.",
        from: (day: string) => `Anything you add starts on ${day}.`,
        range: (from: string, to: string) => `Added from ${from}, runs through ${to}`,
        renew: (name: string) => `Renew ${name}`,
        more: (name: string) => `Add more ${name}`,
        lifetime: "You have Lifetime Pro.",
      };
}

// Dòng dưới nút của thẻ tầng ở trang giá.
export function ownedLine(locale: Locale, owned: OwnedPlan): string {
  const t = ownedStrings(locale);
  if (owned.state === "lifetime") return t.lifetime;
  const day = formatProLastDay(locale, owned.until);
  const first = owned.state === "queued" ? t.inMax : owned.state === "gifted" ? t.gifted(day) : t.until(day);
  return `${first} ${t.from(formatDay(locale, owned.from))}`;
}

// Dòng của từng gói ở trang thanh toán: mua gói này thì cộng từ ngày nào, dùng tới hết ngày nào.
export function addedLine(locale: Locale, owned: OwnedPlan | null, plan: ProPlan, now: number): string | null {
  if (!owned || owned.state === "lifetime" || isLifetime(plan)) return null;
  const end = (isMaxPlan(plan) ? plan.keep?.resumesAt : null) ?? proEndAfter(owned.from, now, plan.months, plan.days ?? 0);
  return ownedStrings(locale).range(formatDay(locale, owned.from), formatProLastDay(locale, end));
}
