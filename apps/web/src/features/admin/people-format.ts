// Phần thuần của bảng Người dùng (people-panel.tsx): tab → bộ lọc API, URL của một lần tải, ngày hoạt động gần nhất.
import type { PeopleCounts, Person } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import type { PageSize } from "./table-state";
import { ALL_ROWS, FETCH_ALL_SIZE } from "./table-state";

export const PEOPLE_TABS = ["people", "peoplePro", "peopleNewsletter", "peopleAdmins"] as const;
export type PeopleTab = (typeof PEOPLE_TABS)[number];

export const PEOPLE_FILTER: Record<PeopleTab, keyof PeopleCounts> = { people: "all", peoplePro: "pro", peopleNewsletter: "consented", peopleAdmins: "admins" };

// Bộ lọc gửi API. Tab "Nhận email" gửi "newsletter": API mới hiểu là "consented" (bí danh), API cũ hiểu là bản tin.
const REQUEST_FILTER: Record<PeopleTab, string> = { people: "all", peoplePro: "pro", peopleNewsletter: "newsletter", peopleAdmins: "admins" };

// Số dòng của một tab; API cũ chưa có "consented" thì dùng số người nhận bản tin.
export function tabCount(counts: PeopleCounts, tab: PeopleTab): number {
  const key = PEOPLE_FILTER[tab];
  return key === "consented" ? (counts.consented ?? counts.newsletter) : counts[key]!;
}

export function isPeopleTab(key: string): key is PeopleTab {
  return (PEOPLE_TABS as readonly string[]).includes(key);
}

export type PeopleView = { tab: PeopleTab; query: string; role: string; status: string; size: PageSize; page: number };

// Query của GET /api/admin/people cho một lần tải. "Tất cả": lô FETCH_ALL_SIZE từ đầu (đi tiếp bằng `next`);
// còn lại offset theo trang.
export function peopleRequest(view: PeopleView) {
  const request = new URLSearchParams();
  if (view.tab !== "people") request.set("filter", REQUEST_FILTER[view.tab]);
  if (view.query.trim()) request.set("query", view.query.trim());
  if (view.role !== "all") request.set("role", view.role);
  if (view.status !== "all") request.set("status", view.status);
  if (view.size === ALL_ROWS) {
    request.set("size", String(FETCH_ALL_SIZE));
  } else {
    request.set("size", String(view.size));
    request.set("offset", String((view.page - 1) * view.size));
  }
  return request;
}

// Hoạt động gần nhất = ngày muộn hơn giữa lần đăng nhập cuối và ngày học cuối (profile_stats); "YYYY-MM-DD" hoặc null.
export function lastActiveDay(person: Pick<Person, "lastLoginAt" | "lastActiveDay">): string | null {
  const login = person.lastLoginAt ? person.lastLoginAt.slice(0, 10) : null;
  const studied = person.lastActiveDay ?? null;
  if (!login) return studied;
  if (!studied) return login;
  return login > studied ? login : studied;
}

const DAY_FORMATS = new Map<Locale, Intl.DateTimeFormat>();

// Một bộ định dạng cho mỗi ngôn ngữ (bảng tới 1000 dòng, mỗi dòng ba ngày). Nhận ISO đầy đủ hoặc "YYYY-MM-DD" (giờ địa phương).
export function formatDay(locale: Locale, value: string | null | undefined) {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  let format = DAY_FORMATS.get(locale);
  if (!format) {
    format = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" });
    DAY_FORMATS.set(locale, format);
  }
  return format.format(date);
}
