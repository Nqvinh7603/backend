import { intlLocale } from "@/lib/format";
import { localePath, type Locale } from "@/lib/i18n";
import { absoluteUrl } from "@/lib/seo";

// Thử thách hôm nay (05/12/2026): một mục FREE mỗi ngày giờ Việt Nam, như nhau cho mọi người (API chọn và lưu,
// apps/api …/challenge). Thứ 2/4/6 trắc nghiệm, thứ 3/5 sửa code AI, cuối tuần một câu trắc nghiệm dễ.
// File này chỉ có kiểu và hàm thuần (challenge.test.ts); gọi API ở use-challenge.ts.

export type ChallengeKind = "quiz" | "code";
// GET /api/challenge/today (công khai). topic: chủ đề của câu trắc nghiệm (tải file trắc nghiệm công khai của chủ đề).
export type ChallengeToday = { day: string; kind: ChallengeKind; item: string; topic?: string | null; titleVi: string; titleEn: string; easy: boolean; tomorrowKind: ChallengeKind; endsAt: string };
// rank: 1 + số người trên bảng đứng trên (null khi chưa có điểm); listed: không bật "ẩn khỏi bảng xếp hạng" nên có mặt
// trên bảng (tên thật nếu hồ sơ công khai, không thì bí danh); alias: bí danh của chính mình, để đánh dấu dòng "Bạn".
export type ChallengeStanding = { rank: number | null; score: number; days: number; listed: boolean; alias?: string | null };
// GET /api/challenge/me: done = đã làm hôm nay (sai cũng tính cho chuỗi), correct = làm đúng.
export type ChallengeStatus = { day: string; done: boolean; correct: boolean; firstCorrect: boolean; streak: number; week: ChallengeStanding };
// Hồ sơ công khai: username/name/avatarUrl, alias null. Người khác: chỉ alias (6 ký tự, API băm từ id, không lộ id).
export type RankingRow = { rank: number; username?: string | null; name?: string | null; avatarUrl?: string | null; alias?: string | null; score: number; days: number };
export type RankingPage = { week: "current" | "previous"; from: string; to: string; items: RankingRow[] };

// URL công khai, mỗi ngôn ngữ một slug: /thu-thach/ và /en/challenge/.
export const CHALLENGE_SLUGS: Record<Locale, string> = { vi: "/thu-thach/", en: "/challenge/" };

export function challengePath(locale: Locale) {
  return localePath(locale, CHALLENGE_SLUGS[locale]);
}

// Link chia sẻ: nguồn ref=challenge-share để trang Nguồn đăng ký đếm được lượt đến từ chia sẻ.
export function challengeShareUrl(locale: Locale) {
  return `${absoluteUrl(challengePath(locale))}?ref=challenge-share`;
}

// Khách muốn giữ chuỗi: đăng ký rồi quay lại đúng trang thử thách.
export function challengeSignupHref(locale: Locale) {
  return `${localePath(locale, "/signup/")}?next=${encodeURIComponent(challengePath(locale))}`;
}

export function rankingHref(locale: Locale, period: "week" | "last" = "week") {
  return `${localePath(locale, "/leaderboard/")}?metric=challenge${period === "last" ? "&period=last" : ""}`;
}

export function exerciseHref(locale: Locale, slug: string) {
  return localePath(locale, `/practice/${slug}/`);
}

export function challengeTitle(today: Pick<ChallengeToday, "titleVi" | "titleEn">, locale: Locale) {
  return locale === "vi" ? today.titleVi : today.titleEn;
}

// 4 → "4", 4.5 → "4,5" (vi) / "4.5" (en).
export function formatScore(score: number, locale: Locale) {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 1 }).format(score);
}

// Còn bao lâu tới thử thách mới (0 giờ Việt Nam): giờ và phút, không âm.
export function untilNext(endsAt: string, now: number): { hours: number; minutes: number } {
  const minutes = Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 60_000));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

// Khách làm câu trắc nghiệm hôm nay: kết quả nhớ ở máy; đăng ký xong (cùng ngày) thì gửi lên để chuỗi bắt đầu từ hôm nay.
export type GuestResult = { day: string; correct: boolean };
export const GUEST_RESULT_KEY = "challenge-guest";

export function parseGuestResult(raw: string | null): GuestResult | null {
  try {
    const value = JSON.parse(raw ?? "null");
    return value && typeof value.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.day) && typeof value.correct === "boolean" ? { day: value.day, correct: value.correct } : null;
  } catch {
    return null;
  }
}

export function shouldClaimGuestResult(saved: GuestResult | null, today: ChallengeToday | null, status: ChallengeStatus | null) {
  return Boolean(saved && today && status && today.kind === "quiz" && saved.day === today.day && !status.done);
}

// Trạng thái của thẻ / trang: chưa tải, không có thử thách, đang mở, đã làm (thành viên) hay khách đã làm (chưa lưu).
export type ChallengeView = "loading" | "none" | "open" | "done" | "guestDone";

export function challengeView(input: { today: ChallengeToday | null | undefined; status: ChallengeStatus | null | undefined; isMember: boolean; guest: GuestResult | null }): ChallengeView {
  const { today, status, isMember, guest } = input;
  if (today === undefined || (isMember && status === undefined)) return "loading";
  if (today === null) return "none";
  if (isMember) return status?.done ? "done" : "open";
  return guest && guest.day === today.day ? "guestDone" : "open";
}
