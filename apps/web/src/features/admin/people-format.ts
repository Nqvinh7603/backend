// Phần thuần của bảng Người dùng (people-panel.tsx): ngày hoạt động gần nhất, định dạng ngày. Bộ lọc nằm ở admin-filters.ts.
import type { Person, PersonPro } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";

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

// Token thứ hai cạnh nhãn Pro: Pro này từ đâu. Trả phí thắng mọi nguồn khác (khách trả phí được gia hạn 7 ngày vẫn là
// Trả phí); rồi tặng (admin cấp, lời mời), rồi mời bạn, đóng góp. API cũ không có primarySource thì đoán theo kỳ hôm nay.
export type ProKind = "paid" | "gifted" | "referral" | "contribution";

export function proKind(pro: PersonPro): ProKind {
  if (pro.paid) return "paid";
  const source = pro.primarySource ?? pro.source;
  if (source === "PAYMENT") return "paid";
  if (source === "REFERRAL") return "referral";
  if (source === "CONTRIBUTION") return "contribution";
  return "gifted";
}
