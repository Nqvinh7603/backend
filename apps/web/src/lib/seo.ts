import type { Metadata } from "next";
import { localePath, type Locale } from "./i18n";

// Địa chỉ công khai của site: URL chuẩn (canonical) và hreflang dựng từ đây.
export const SITE_URL = process.env.SITE_URL ?? "https://backend.vinhnq.com";

// path không có /en, có dấu / cuối (vd. "/posts/redis-cache/"). Chỉ dùng cho trang công khai: trang cần đăng nhập để noindex.
export function pageAlternates(locale: Locale, path: string): Metadata["alternates"] {
  return { canonical: localePath(locale, path), languages: { vi: path, en: localePath("en", path), "x-default": path } };
}

// URL tuyệt đối (link chia sẻ, og:url, og:image).
export function absoluteUrl(path: string) {
  return `${SITE_URL.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}
