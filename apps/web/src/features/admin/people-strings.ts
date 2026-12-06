import type { PersonPro } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";

// Chữ của bảng Người dùng (people-panel.tsx). Cột và nút dùng chung với bảng cũ (vai trò, khoá tài khoản) nằm ở strings.ts.
const strings = {
  vi: {
    columns: { user: "Người dùng", role: "Vai trò", plan: "Gói", newsletter: "Email ưu đãi", source: "Nguồn", joined: "Tham gia", active: "Hoạt động gần nhất" },
    free: "Thường",
    pro: "Pro",
    proUntil: (date: string) => `đến ${date}`,
    proForever: "không hết hạn",
    proSource: { PAYMENT: "thanh toán", INVITE: "lời mời", REFERRAL: "giới thiệu", MANUAL: "cấp tay", REQUEST: "yêu cầu" } satisfies Record<PersonPro["source"], string>,
    subscribed: "Đang nhận",
    consent: { consented: "Đồng ý", optedOut: "Đã huỷ", unasked: "Chưa hỏi" },
    consentSource: { signup: "đăng ký", prompt: "lời mời trên trang", checkout: "trang thanh toán", paywall: "khung khoá Pro", settings: "cài đặt" },
    disabled: "Đã khoá",
    never: "Chưa đăng nhập",
    actions: (name: string) => `Thao tác với ${name}`,
    grant: "Cấp Pro",
    revoke: "Thu hồi Pro",
    views: "Lịch sử xem",
    detail: "Xem chi tiết",
    granted: (email: string) => `Đã cấp Pro cho ${email}.`,
    empty: "Không có người dùng nào khớp bộ lọc.",
  },
  en: {
    columns: { user: "Person", role: "Role", plan: "Plan", newsletter: "Offer emails", source: "Source", joined: "Joined", active: "Last active" },
    free: "Free",
    pro: "Pro",
    proUntil: (date: string) => `until ${date}`,
    proForever: "no end date",
    proSource: { PAYMENT: "payment", INVITE: "invite", REFERRAL: "referral", MANUAL: "granted", REQUEST: "request" } satisfies Record<PersonPro["source"], string>,
    subscribed: "Subscribed",
    consent: { consented: "Agreed", optedOut: "Opted out", unasked: "Not asked" },
    consentSource: { signup: "sign-up", prompt: "on-site prompt", checkout: "checkout page", paywall: "Pro lock", settings: "settings" },
    disabled: "Disabled",
    never: "Never signed in",
    actions: (name: string) => `Actions for ${name}`,
    grant: "Grant Pro",
    revoke: "Revoke Pro",
    views: "View history",
    detail: "View details",
    granted: (email: string) => `Granted Pro to ${email}.`,
    empty: "No one matches these filters.",
  },
};

export type PeopleStrings = (typeof strings)["vi"];

export function peopleStrings(locale: Locale): PeopleStrings {
  return strings[locale];
}
