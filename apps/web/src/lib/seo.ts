import type { Metadata } from "next";
import { localePath, locales, type Locale } from "./i18n";

// Địa chỉ công khai của site, MỘT chỗ duy nhất: canonical, hreflang, og:url, og:image, sitemap, robots, JSON-LD, link chia sẻ
// đều dựng từ đây. Đổi tên miền (vd. sang https://steelreed.com) = đặt biến môi trường SITE_URL lúc `next build`
// (CI: biến repo `SITE_URL`, Docker: `--build-arg SITE_URL=…`). Trang dựng sẵn lúc build, nên đổi lúc chạy không có tác dụng.
const DEFAULT_SITE_URL = "https://backend.vinhnq.com";
export const SITE_URL = normalizeOrigin(process.env.SITE_URL || DEFAULT_SITE_URL);
// Tên miền trần (không giao thức), cho chữ hiển thị như "Sổ ôn Backend (backend.vinhnq.com)".
export const SITE_HOST = new URL(SITE_URL).host;

export function normalizeOrigin(value: string) {
  return new URL(value).origin;
}

// og:locale theo chuẩn ngôn ngữ_VÙNG.
export const OG_LOCALES: Record<Locale, string> = { vi: "vi_VN", en: "en_US" };
// Mã ngôn ngữ cho hreflang, <html lang> và inLanguage của JSON-LD.
export const LANGUAGE_TAGS: Record<Locale, string> = { vi: "vi", en: "en" };

// Google cắt mô tả quanh 155–160 ký tự: cắt ở ranh giới từ, thêm dấu "…".
export const DESCRIPTION_MAX = 160;
export function clampDescription(text: string, max = DESCRIPTION_MAX) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

// URL tuyệt đối (link chia sẻ, og:url, og:image, sitemap).
export function absoluteUrl(path: string) {
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

// Các bản ngôn ngữ của một trang, dạng tuyệt đối: { vi, en, x-default }. x-default là bản tiếng Việt (gốc site).
export function languageAlternates(path: string): Record<string, string> {
  const entries: [string, string][] = locales.map((locale) => [LANGUAGE_TAGS[locale], absoluteUrl(localePath(locale, path))]);
  return { ...Object.fromEntries(entries), "x-default": absoluteUrl(localePath("vi", path)) };
}

// path không có /en, có dấu / cuối (vd. "/posts/redis-cache/"). Chỉ dùng cho trang công khai: trang cần đăng nhập để noindex.
export function pageAlternates(locale: Locale, path: string): Metadata["alternates"] {
  return { canonical: absoluteUrl(localePath(locale, path)), languages: languageAlternates(path) };
}

// Ảnh chia sẻ mặc định của site (vẽ bằng scripts/build-post-covers.mjs), cho trang không có bìa riêng.
export function siteOgImage(locale: Locale) {
  return `/covers/og/${locale}/_site.png`;
}

type PageSeo = {
  locale: Locale;
  // path không có /en, có dấu / cuối.
  path: string;
  title: string;
  // Khi tiêu đề là cả câu (trang chủ), bỏ mẫu "%s · Tên site".
  absoluteTitle?: boolean;
  description: string;
  siteName: string;
  image?: { url: string; alt: string };
  article?: { publishedTime: string; modifiedTime: string; authors?: string[]; tags?: string[] };
};

// Metadata đủ bộ cho một trang công khai: title, description (≤ 160), canonical, hreflang (vi, en, x-default),
// Open Graph (locale + locale thay thế, ảnh 1200×630 PNG) và Twitter card. Next gộp metadata nông theo khoá,
// nên openGraph ở đây phải tự mang siteName (khối openGraph của layout bị thay hẳn).
export function pageMetadata(seo: PageSeo): Metadata {
  const description = clampDescription(seo.description);
  const url = absoluteUrl(localePath(seo.locale, seo.path));
  const image = { url: absoluteUrl(seo.image?.url ?? siteOgImage(seo.locale)), width: 1200, height: 630, alt: seo.image?.alt ?? seo.siteName, type: "image/png" };
  const common = {
    url,
    title: seo.title,
    description,
    siteName: seo.siteName,
    locale: OG_LOCALES[seo.locale],
    alternateLocale: locales.filter((locale) => locale !== seo.locale).map((locale) => OG_LOCALES[locale]),
    images: [image],
  };
  return {
    title: seo.absoluteTitle ? { absolute: seo.title } : seo.title,
    description,
    alternates: pageAlternates(seo.locale, seo.path),
    openGraph: seo.article ? { ...common, type: "article", ...seo.article } : { ...common, type: "website" },
    twitter: { card: "summary_large_image", title: seo.title, description, images: [image.url] },
  };
}
