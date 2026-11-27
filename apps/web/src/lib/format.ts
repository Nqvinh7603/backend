import type { Locale } from "./i18n";

// Một chỗ chọn locale cho Intl (polish-checklist.md, mục 7): ngày, giờ, số trên cả site cùng một kiểu.
// Tiếng Việt vi-VN (27/11/2026, 1.204), tiếng Anh en-US (Nov 27, 2026, 1,204).
export const INTL_LOCALES = { vi: "vi-VN", en: "en-US" } as const satisfies Record<Locale, string>;

export function intlLocale(locale: Locale) {
  return INTL_LOCALES[locale];
}
