import type { CurrentUser } from "@/features/auth/current-user";
import type { TrialStatus } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { formatProLastDay } from "@/lib/pro-expiry";

// Dòng trạng thái ở đầu menu tài khoản: một nhãn hạng (Quản trị / Pro Max / Pro / Thành viên) và một câu ngắn có ích ngay
// (Pro tới ngày nào, còn mấy ngày; thành viên còn mấy lượt thử Pro hôm nay). Thuần, không gọi mạng: dễ test.
export type AccountStatus =
  | { kind: "staff" }
  // Ngày hết của API là Max cộng Pro nối sau, không phải ngày hết Max: không ghi ngày ở đây, trang Gói của tôi có đủ.
  | { kind: "max" }
  | { kind: "pro"; expiresAt: string | null; daysLeft: number | null }
  | { kind: "member"; trial: { remaining: number; limit: number } | null };

const DAY_MS = 86_400_000;

export function accountStatus(user: Pick<CurrentUser, "tier" | "bypass" | "max" | "proExpiresAt">, trial: TrialStatus | null | undefined, now = Date.now()): AccountStatus {
  if (user.bypass) return { kind: "staff" };
  if (user.max) return { kind: "max" };
  if (user.tier === "PRO") {
    const expiresAt = user.proExpiresAt ?? null;
    const end = expiresAt ? Date.parse(expiresAt) : Number.NaN;
    return Number.isNaN(end) ? { kind: "pro", expiresAt: null, daysLeft: null } : { kind: "pro", expiresAt, daysLeft: Math.max(0, Math.ceil((end - now) / DAY_MS)) };
  }
  // Lượt thử chính là câu chuyên sâu (3/ngày); API cũ hoặc chưa tải xong thì chỉ hiện nhãn "Thành viên".
  const answers = trial?.answers;
  return { kind: "member", trial: answers ? { remaining: Math.max(0, answers.remaining), limit: answers.limit } : null };
}

const STRINGS = {
  vi: {
    staff: "Quản trị",
    pro: "Pro",
    member: "Thành viên",
    until: (date: string) => `đến ${date}`,
    daysLeft: (days: number) => (days === 0 ? "hết hạn hôm nay" : `còn ${days} ngày`),
    // Pro không có ngày hết (gói trọn đời, hoặc quản trị cấp không thời hạn).
    forever: "trọn đời",
    trial: (left: number, limit: number) => (left === 0 ? "Hết lượt thử Pro hôm nay" : `Còn ${left}/${limit} lượt thử Pro hôm nay`),
  },
  en: {
    staff: "Admin",
    pro: "Pro",
    member: "Member",
    until: (date: string) => `until ${date}`,
    daysLeft: (days: number) => (days === 0 ? "ends today" : `${days} ${days === 1 ? "day" : "days"} left`),
    forever: "lifetime",
    trial: (left: number, limit: number) => (left === 0 ? "No Pro trials left today" : `${left}/${limit} Pro trials left today`),
  },
} satisfies Record<Locale, unknown>;

// Ngày cuối còn Pro theo giờ Việt Nam (expiresAt - 1s, xem lib/pro-expiry): vi 04/01/2027, en Jan 4, 2027.
function formatDate(iso: string, locale: Locale) {
  return formatProLastDay(locale, iso, locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
}

// Một dòng: "Pro, trọn đời", "Thành viên, Còn 2/3 lượt thử Pro hôm nay".
export function accountStatusLine(status: AccountStatus, locale: Locale) {
  const { label, detail } = accountStatusText(status, locale);
  return detail ? `${label}, ${detail}` : label;
}

export function accountStatusText(status: AccountStatus, locale: Locale): { label: string; detail: string | null } {
  const t = STRINGS[locale];
  if (status.kind === "staff") return { label: t.staff, detail: null };
  if (status.kind === "max") return { label: "Pro Max", detail: null };
  if (status.kind === "pro") {
    if (!status.expiresAt || status.daysLeft === null) return { label: t.pro, detail: t.forever };
    return { label: t.pro, detail: `${t.until(formatDate(status.expiresAt, locale))}, ${t.daysLeft(status.daysLeft)}` };
  }
  return { label: t.member, detail: status.trial ? t.trial(status.trial.remaining, status.trial.limit) : null };
}
