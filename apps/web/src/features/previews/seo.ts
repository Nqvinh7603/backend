import type { Metadata } from "next";
import { getStrings, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

// Metadata đủ bộ (title, description ≤ 160, canonical, hreflang vi/en/x-default, Open Graph, Twitter) cho bản xem trước.
// path: URL chuẩn (không có /en, có dấu / cuối): canonical trỏ về URL công khai, không phải route nội bộ /preview/.
export function previewMetadata(locale: Locale, path: string, title: string, description: string): Metadata {
  return pageMetadata({ locale, path, title, description, siteName: getStrings(locale).siteTitle });
}

// Đoạn đầu của đề Markdown (câu bối cảnh), bỏ dấu Markdown inline: dùng cho meta description.
export function firstParagraph(markdown: string) {
  const paragraph = markdown.trim().split(/\n\s*\n/)[0] ?? "";
  return paragraph.replace(/\*\*|__|`|\*/g, "").replace(/\s+/g, " ").trim();
}
