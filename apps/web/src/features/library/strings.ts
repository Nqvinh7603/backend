import type { Locale } from "@/lib/i18n";

// Chữ của Thư viện bài viết. Để riêng vì chỉ màn này dùng.
const strings = {
  vi: {
    lead: "Java backend từ nền tảng tới system design: mỗi bài một chủ đề, đi thẳng vào cơ chế, có ví dụ chạy được.",
    stats: { posts: "bài viết", topics: "chủ đề", hours: "giờ đọc" },
    search: "Tìm bài viết",
    searchLabel: "Tìm trong tiêu đề, mô tả và tag",
    area: "Khu vực",
    allAreas: "Mọi khu vực",
    level: "Cấp độ",
    allLevels: "Mọi cấp độ",
    tag: "Tag",
    allTags: "Mọi tag",
    sort: "Sắp xếp",
    sorts: { newest: "Mới nhất", shortest: "Đọc nhanh trước" },
    count: (shown: number, total: number) => (shown === total ? `${total} bài` : `${shown} trên ${total} bài`),
    range: (from: number, to: number, total: number) => `Hiển thị ${from}–${to} trong ${total} bài`,
    filteredFrom: (all: number) => ` (lọc từ ${all})`,
    pagination: "Phân trang",
    prevPage: "Trang trước",
    nextPage: "Trang sau",
    pageOf: (page: number, count: number) => `${page} / ${count}`,
    minutes: (count: number) => `${count} phút đọc`,
    locked: "Cần đăng nhập",
    pageLabel: (page: number) => `Trang ${page}`,
    clear: "Xoá bộ lọc",
    clearSearch: "Xoá ô tìm",
    emptyTitle: "Không có bài nào khớp",
    emptyBody: "Thử bỏ bớt bộ lọc hoặc tìm bằng từ khác.",
  },
  en: {
    lead: "Java backend from the fundamentals to system design: one topic per post, straight to the mechanics, with runnable examples.",
    stats: { posts: "posts", topics: "topics", hours: "hours of reading" },
    search: "Search posts",
    searchLabel: "Search titles, descriptions and tags",
    area: "Area",
    allAreas: "All areas",
    level: "Level",
    allLevels: "All levels",
    tag: "Tag",
    allTags: "All tags",
    sort: "Sort",
    sorts: { newest: "Newest", shortest: "Quickest read" },
    count: (shown: number, total: number) => (shown === total ? `${total} ${total === 1 ? "post" : "posts"}` : `${shown} of ${total} posts`),
    range: (from: number, to: number, total: number) => `Showing ${from}–${to} of ${total} posts`,
    filteredFrom: (all: number) => ` (filtered from ${all})`,
    pagination: "Pagination",
    prevPage: "Previous page",
    nextPage: "Next page",
    pageOf: (page: number, count: number) => `${page} / ${count}`,
    minutes: (count: number) => `${count} min read`,
    locked: "Sign-in required",
    pageLabel: (page: number) => `Page ${page}`,
    clear: "Clear filters",
    clearSearch: "Clear search",
    emptyTitle: "No posts match",
    emptyBody: "Try removing a filter or searching with other words.",
  },
};

export function libraryStrings(locale: Locale) {
  return strings[locale];
}

export type LibraryStrings = ReturnType<typeof libraryStrings>;
