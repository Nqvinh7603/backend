export const locales = ["vi", "en"] as const;
export type Locale = (typeof locales)[number];

// Tiếng Việt nằm ở gốc, tiếng Anh nằm dưới /en.
export function localePath(locale: Locale, path: string) {
  return locale === "vi" ? path : `/en${path}`;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "vi" ? "en" : "vi";
}

export function formatDate(date: Date, locale: Locale) {
  // Ngày trong frontmatter là nửa đêm UTC, đọc theo múi giờ khác sẽ lệch một ngày.
  const options: Intl.DateTimeFormatOptions = locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" };
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { ...options, timeZone: "UTC" }).format(date);
}

export function formatMonth(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export const languageNames: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };

const strings = {
  vi: {
    siteTitle: "Blog của Vinh",
    siteDescription: "Ghi chép mỗi ngày về system design, Java và các công nghệ backend của Nguyễn Quang Vinh.",
    eyebrow: "Sổ tay kỹ thuật của Nguyễn Quang Vinh",
    heroTitle: "Mỗi ngày học một chút, *ghi lại ở đây.*",
    heroBody: "Những kiến thức hay ho về system design, Java và các công nghệ mình đang tìm hiểu.",
    nav: { posts: "Bài viết", topics: "Chủ đề", main: "Điều hướng chính", mobile: "Điều hướng di động", skip: "Đến nội dung chính", language: "Read in English", theme: "Đổi giao diện", menu: "Mở menu" },
    latest: "Bài mới nhất",
    topics: "Chủ đề",
    allTopics: "Tất cả chủ đề",
    empty: "Chưa có bài viết nào.",
    postsCount: (count: number) => `${count} bài viết`,
    minutes: (count: number) => `${count} phút đọc`,
    updated: "Cập nhật",
    outline: "Trong bài này",
    newer: "Bài mới hơn",
    older: "Bài cũ hơn",
    back: "Tất cả bài viết",
    copy: "Sao chép",
    copied: "Đã chép",
    notFound: "Không tìm thấy trang này.",
  },
  en: {
    siteTitle: "Vinh's Blog",
    siteDescription: "Daily notes on system design, Java and backend technology by Nguyen Quang Vinh.",
    eyebrow: "The engineering notebook of Nguyen Quang Vinh",
    heroTitle: "Learn a little every day, *write it down.*",
    heroBody: "Useful things I pick up about system design, Java and the technology I am exploring.",
    nav: { posts: "Posts", topics: "Topics", main: "Main", mobile: "Mobile", skip: "Skip to content", language: "Đọc bằng tiếng Việt", theme: "Toggle theme", menu: "Open menu" },
    latest: "Latest posts",
    topics: "Topics",
    allTopics: "All topics",
    empty: "No posts yet.",
    postsCount: (count: number) => `${count} ${count === 1 ? "post" : "posts"}`,
    minutes: (count: number) => `${count} min read`,
    updated: "Updated",
    outline: "On this page",
    newer: "Newer",
    older: "Older",
    back: "All posts",
    copy: "Copy",
    copied: "Copied",
    notFound: "This page could not be found.",
  },
};

export function getStrings(locale: Locale) {
  return strings[locale];
}
