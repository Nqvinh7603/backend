import type { Locale } from "@/lib/i18n";
import overrides from "./cover-overrides.json";

// Đường dẫn ảnh bìa (vẽ sẵn bằng scripts/build-post-covers.mjs). Ảnh tự làm ở public/covers/<slug>.(png|jpg|webp) thắng ảnh vẽ;
// danh sách ảnh tự làm do script ghi vào cover-overrides.json.
const custom: Record<string, string> = overrides;

export function postCoverSrc(locale: Locale, slug: string) {
  return custom[slug] ?? `/covers/posts/${locale}/${slug}.svg`;
}

// og:image 1200×630 PNG (mạng xã hội không đọc SVG).
export function postOgImage(locale: Locale, slug: string) {
  return `/covers/og/${locale}/${slug}.png`;
}

export function stageCoverSrc(locale: Locale, stageId: string) {
  return `/covers/stages/${locale}/${stageId}.svg`;
}
