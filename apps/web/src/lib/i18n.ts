// Chữ hiển thị: phần dùng chung với site cũ lấy từ src/lib/i18n.ts ở gốc repo; phần chỉ bản mới có nằm ở `web` bên dưới.
import { getStrings as getSharedStrings, localePath, locales, otherLocale, type Locale } from "@shared/lib/i18n";

export { localePath, locales, otherLocale, type Locale };

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

const web = {
  vi: {
    // Tagline thương hiệu (DESIGN.md): mô tả mặc định (og, meta), manifest, dải trái màn đăng nhập.
    tagline: "Đọc đến đâu, chắc đến đó.",
    hero: {
      eyebrow: "Ôn phỏng vấn Java backend",
      title: "Hiểu tận gốc Java backend. Trả lời phỏng vấn tự tin.",
      body: "Lộ trình rõ ràng, bài viết đi thẳng vào bản chất, thẻ ôn mỗi ngày và một dự án ví điện tử để tự tay làm. Đăng nhập để lưu tiến độ trên mọi máy.",
      start: "Bắt đầu học",
      review: "Ôn phỏng vấn",
      points: ["Mỗi ngày 20 phút", "Thực hành MiniWallet", "Hỏi đáp kiểu phỏng vấn"],
      simulation: "Đang chạy: ví điện tử MiniWallet",
    },
    stagesTitle: "Lộ trình tám chặng",
    stagesBody: "Mỗi vạch là một chặng, dài theo số bài; chặng sau dựa trên chặng trước.",
    latestTitle: "Bài mới",
    latestBody: "Bài vừa viết hoặc vừa cập nhật.",
    seeAll: "Xem tất cả",
    seeRoadmap: "Xem lộ trình",
    seeLibrary: "Mở thư viện",
    posts: (count: number) => `${count} bài`,
    minutes: (count: number) => `${count} phút đọc`,
    signIn: "Đăng nhập",
    signInGoogle: "Đăng nhập bằng Google",
    signOut: "Đăng xuất",
    onThisPage: "Trong bài này",
    copyCode: "Chép code",
    readNext: "Đọc tiếp trên lộ trình",
    relatedPosts: "Bài liên quan",
    comingSoon: "Đang chuyển sang bản mới",
    hot: "Hot",
    searchHint: "Tìm bài viết, câu hỏi…",
    searchQuestions: "Câu hỏi phỏng vấn",
    menu: {
      groups: { mine: "Của tôi", admin: "Quản trị" },
      today: "Hôm nay",
      roadmap: "Lộ trình",
      posts: "Bài viết",
      library: "Thư viện",
      book: "Đọc theo chương",
      interview: "Phỏng vấn",
      simulations: "Mô phỏng",
      exercises: "Bài tập",
      vocab: "Từ vựng",
      progress: "Tiến độ",
      saved: "Đã lưu",
      leaderboard: "Bảng xếp hạng",
      more: "Thêm",
      signInPrompt: "Đăng nhập để lưu tiến độ, chuỗi ngày học và bài đã lưu trên mọi máy.",
      about: "Giới thiệu",
      admin: "Quản trị",
    },
  },
  en: {
    tagline: "Read your way to a steel-solid backend.",
    hero: {
      eyebrow: "Java backend interview prep",
      title: "Understand Java backend at the root. Answer interviews with confidence.",
      body: "A clear roadmap, focused articles, daily review cards and an e-wallet project to build yourself. Sign in to keep your progress on every device.",
      start: "Start learning",
      review: "Interview review",
      points: ["20 minutes a day", "Hands-on MiniWallet", "Interview-style Q&A"],
      simulation: "Live: the MiniWallet e-wallet",
    },
    stagesTitle: "The eight-stage roadmap",
    stagesBody: "Each bar is a stage, as long as its post count; every stage builds on the one before.",
    latestTitle: "Latest posts",
    latestBody: "Recently written or updated.",
    seeAll: "See all",
    seeRoadmap: "Open the roadmap",
    seeLibrary: "Open the library",
    posts: (count: number) => `${count} ${count === 1 ? "post" : "posts"}`,
    minutes: (count: number) => `${count} min read`,
    signIn: "Sign in",
    signInGoogle: "Sign in with Google",
    signOut: "Sign out",
    onThisPage: "On this page",
    copyCode: "Copy code",
    readNext: "Next on the roadmap",
    relatedPosts: "Related posts",
    comingSoon: "Moving to the new site",
    hot: "Hot",
    searchHint: "Search posts, questions…",
    searchQuestions: "Interview questions",
    menu: {
      groups: { mine: "Yours", admin: "Admin" },
      today: "Today",
      roadmap: "Roadmap",
      posts: "Posts",
      library: "Library",
      book: "Read by chapter",
      interview: "Interview",
      simulations: "Simulations",
      exercises: "Exercises",
      vocab: "Vocabulary",
      progress: "Progress",
      saved: "Saved",
      leaderboard: "Leaderboard",
      more: "More",
      signInPrompt: "Sign in to keep your progress, streak and saved posts on every device.",
      about: "About",
      admin: "Admin",
    },
  },
} as const;

export function getStrings(locale: Locale) {
  return { ...getSharedStrings(locale), web: web[locale] };
}

export type Strings = ReturnType<typeof getStrings>;
