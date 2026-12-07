// Trang Hoạt động (/admin/activity/, mở từ Tổng quan): kiểu của GET /api/admin/activity và các hàm thuần về ngày giờ Việt Nam.

export const ACTIVITY_ZONE = "Asia/Ho_Chi_Minh";

export type ActivityRow = {
  id: number;
  name?: string | null;
  email: string;
  avatarUrl?: string | null;
  joinedAt: string;
  pro: boolean;
  questions: number;
  posts: number;
  codeRuns: number;
  codeSubmits: number;
  mocks: number;
  challenges: number;
  checkouts: number;
  orders: number;
  paid: number;
  firstAt?: string | null;
  lastAt?: string | null;
  score: number;
};
export type ActivityKpis = {
  activeMembers: number;
  signups: number;
  questions: number;
  posts: number;
  codeRuns: number;
  codeSubmits: number;
  mocks: number;
  challenges: number;
  checkouts: number;
  ordersCreated: number;
  ordersPaid: number;
};
// Một trang đánh số (page 0-based) của ngày; kpis có ở mọi trang, total = số thành viên hoạt động (= kpis.activeMembers).
export type ActivityPage = { day: string; from: string; to: string; kpis?: ActivityKpis | null; items: ActivityRow[]; total: number; page: number; size: number };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

// Ngày Việt Nam (YYYY-MM-DD) của một thời điểm.
export function vnDay(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ACTIVITY_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

// ?day= hợp lệ (đúng dạng, là ngày có thật, không sau hôm nay), không thì hôm nay.
export function readDay(value: string | null | undefined, today: string): string {
  if (!value || !DAY.test(value)) return today;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return today;
  return value > today ? today : value;
}

export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Giờ:phút theo giờ Việt Nam, "08:05–21:30"; một mốc thì một giờ; không có thì "—".
export function timeRange(first: string | null | undefined, last: string | null | undefined): string {
  const format = (value: string) => new Intl.DateTimeFormat("en-GB", { timeZone: ACTIVITY_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
  if (!first && !last) return "—";
  const a = format((first ?? last)!);
  const b = format((last ?? first)!);
  return a === b ? a : `${a}–${b}`;
}

// Người dùng tham gia đúng ngày đang xem (giờ Việt Nam).
export function joinedOn(joinedAt: string, day: string): boolean {
  return vnDay(new Date(joinedAt)) === day;
}
