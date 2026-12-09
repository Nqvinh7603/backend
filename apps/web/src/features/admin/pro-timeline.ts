// Dòng thời gian quyền truy cập của một thành viên (GET /api/admin/pro/users/{id}/timeline, 09/12/2026): phần thuần.
// "Max đến hết X, sau đó Pro N ngày, đến hết Y". Ngày cuối = mốc kết thúc - 1 giây theo giờ VN (formatProLastDay).
import { formatProLastDay } from "@/lib/pro-expiry";
import type { Locale } from "@/lib/i18n";
import type { ProStrings } from "./pro-strings";

export type AccessPeriod = { id: number; plan: "PRO" | "MAX"; source: string; startsAt: string; expiresAt: string | null; revokedAt: string | null; orderId: number | null; note: string | null; active: boolean; shifted: number };

export type AccessTimeline = { max: boolean; maxUntil: string | null; proAfterMax: boolean; proAfterMaxDays: number; proAfterMaxUntil: string | null; active: boolean; lifetime: boolean; accessUntil: string | null; periods: AccessPeriod[] };

export type MaxLaunch = { enabled: boolean; launchedAt: string | null; offerEndsAt: string | null };

export const timelinePath = (userId: number) => `/admin/pro/users/${userId}/timeline`;

export function timelineSummary(text: ProStrings, locale: Locale, timeline: AccessTimeline): string {
  const day = (iso: string) => formatProLastDay(locale, iso);
  if (timeline.max && timeline.maxUntil) {
    const head = text.timelineMax(day(timeline.maxUntil));
    if (!timeline.proAfterMax) return head;
    return `${head}, ${timeline.proAfterMaxUntil ? text.timelineThenPro(timeline.proAfterMaxDays, day(timeline.proAfterMaxUntil)) : text.timelineThenLifetime}`;
  }
  if (!timeline.active) return text.timelineNone;
  return timeline.lifetime || !timeline.accessUntil ? text.timelineLifetime : text.timelinePro(day(timeline.accessUntil));
}
