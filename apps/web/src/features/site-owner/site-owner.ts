import type { Locale } from "@/lib/i18n";

// Thông tin chủ sở hữu ở chân trang (Nghị định 248/2026, Điều 4). Chủ dự án tự điền ở Quản trị › Cài đặt › Hệ thống; không ghi vào
// code vì repo công khai.
export type SiteOwner = { name: string; address: string; taxCode: string; phone: string };

export const SITE_OWNER_TAG = "site-owner";
export const EMPTY_OWNER: SiteOwner = { name: "", address: "", taxCode: "", phone: "" };

const LABELS = {
  vi: { name: "Chủ sở hữu website", address: "Địa chỉ", taxCode: "Mã số thuế", phone: "Số điện thoại" },
  en: { name: "Website owner", address: "Address", taxCode: "Tax code", phone: "Phone" },
} satisfies Record<Locale, Record<keyof SiteOwner, string>>;

export const ownerLabels = (locale: Locale) => LABELS[locale];

export function parseSiteOwner(body: unknown): SiteOwner | null {
  if (typeof body !== "object" || body === null) return null;
  const read = (key: keyof SiteOwner) => {
    const value = (body as Record<string, unknown>)[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const owner = { name: read("name"), address: read("address"), taxCode: read("taxCode"), phone: read("phone") };
  return isComplete(owner) ? owner : null;
}

export function isComplete(owner: SiteOwner): boolean {
  return Boolean(owner.name.trim() && owner.address.trim() && owner.taxCode.trim());
}

// Để trống hết là gỡ khỏi chân trang; điền dở thì chưa lưu được.
export function canSave(owner: SiteOwner): boolean {
  return isComplete(owner) || Object.values(owner).every((value) => !value.trim());
}

// Các dòng có nội dung, theo thứ tự hiện ở chân trang.
export function ownerRows(owner: SiteOwner, locale: Locale): { label: string; value: string }[] {
  return (["name", "address", "taxCode", "phone"] as const).filter((key) => owner[key]).map((key) => ({ label: LABELS[locale][key], value: owner[key] }));
}
