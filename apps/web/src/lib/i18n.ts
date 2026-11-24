// Chữ hiển thị: phần dùng chung với site cũ lấy từ src/lib/i18n.ts ở gốc repo; phần chỉ bản mới có nằm ở `web` bên dưới.
import { getStrings as getSharedStrings, localePath, locales, otherLocale, type Locale } from "@shared/lib/i18n";

export { localePath, locales, otherLocale, type Locale };

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

const web = {
  vi: {
    hero: {
      eyebrow: "Ôn phỏng vấn Java backend",
      title: "Từ Junior lên Senior Java backend, mỗi ngày một chút",
      body: "Lộ trình rõ ràng, bài viết ngắn gọn, thẻ ôn mỗi ngày và một dự án ví điện tử để tự tay làm. Đăng nhập Google để lưu tiến độ trên mọi máy.",
      start: "Bắt đầu học",
      review: "Ôn phỏng vấn",
      points: ["Mỗi ngày 20 phút", "Thực hành MiniWallet", "Hỏi đáp kiểu phỏng vấn"],
      simulation: "Đang chạy: ví điện tử MiniWallet",
    },
    stagesTitle: "Lộ trình nổi bật",
    stagesBody: "Tám chặng từ Java cơ bản tới kỹ năng senior, mỗi chặng có bài viết, thẻ ôn và câu hỏi phỏng vấn.",
    latestTitle: "Bài mới",
    latestBody: "Bài vừa viết hoặc vừa cập nhật.",
    seeAll: "Xem tất cả",
    posts: (count: number) => `${count} bài`,
    minutes: (count: number) => `${count} phút đọc`,
    signIn: "Đăng nhập",
    signInGoogle: "Đăng nhập bằng Google",
    signOut: "Đăng xuất",
    onThisPage: "Trong bài này",
    readNext: "Đọc tiếp trên lộ trình",
    comingSoon: "Đang chuyển sang bản mới",
    comingSoonBody: "Mục này còn ở bản cũ trong lúc chuyển. Các bài viết và lộ trình đã có ở bản mới.",
    hot: "Hot",
    menu: {
      groups: { learn: "Học", practice: "Luyện", mine: "Của tôi" },
      today: "Hôm nay",
      roadmap: "Lộ trình",
      library: "Thư viện bài viết",
      libraryShort: "Thư viện",
      book: "Sách tóm tắt",
      flashcards: "Ôn thẻ",
      interview: "Phỏng vấn thử",
      simulations: "Mô phỏng hệ thống",
      project: "Dự án MiniWallet",
      progress: "Tiến độ",
      saved: "Đã lưu",
      more: "Thêm",
      signInPrompt: "Đăng nhập để lưu tiến độ, chuỗi ngày học và bài đã lưu trên mọi máy.",
      about: "Về tác giả",
    },
    about: {
      experience: "Kinh nghiệm",
      projects: "Dự án thật, bài học trên site",
      projectsBody: "Mỗi dự án dẫn tới những bài viết rút ra từ chính nó.",
      skills: "Kỹ năng",
      team: (size: number) => `Đội ${size} người`,
      cv: "Tải CV",
      portfolio: "Portfolio",
    },
  },
  en: {
    hero: {
      eyebrow: "Java backend interview prep",
      title: "From Junior to Senior Java backend, a little every day",
      body: "A clear roadmap, short posts, daily review cards and an e-wallet project to build yourself. Sign in with Google to keep your progress on every device.",
      start: "Start learning",
      review: "Interview review",
      points: ["20 minutes a day", "Hands-on MiniWallet", "Interview-style Q&A"],
      simulation: "Live: the MiniWallet e-wallet",
    },
    stagesTitle: "Featured roadmap",
    stagesBody: "Eight stages from Java basics to senior skills, each with posts, review cards and interview questions.",
    latestTitle: "Latest posts",
    latestBody: "Recently written or updated.",
    seeAll: "See all",
    posts: (count: number) => `${count} ${count === 1 ? "post" : "posts"}`,
    minutes: (count: number) => `${count} min read`,
    signIn: "Sign in",
    signInGoogle: "Sign in with Google",
    signOut: "Sign out",
    onThisPage: "On this page",
    readNext: "Next on the roadmap",
    comingSoon: "Moving to the new site",
    comingSoonBody: "This section still lives on the old site during the move. Posts and the roadmap are already here.",
    hot: "Hot",
    menu: {
      groups: { learn: "Learn", practice: "Practice", mine: "Yours" },
      today: "Today",
      roadmap: "Roadmap",
      library: "Post library",
      libraryShort: "Library",
      book: "Summary book",
      flashcards: "Flashcards",
      interview: "Mock interview",
      simulations: "System simulations",
      project: "MiniWallet project",
      progress: "Progress",
      saved: "Saved",
      more: "More",
      signInPrompt: "Sign in to keep your progress, streak and saved posts on every device.",
      about: "About the author",
    },
    about: {
      experience: "Experience",
      projects: "Real projects, lessons on this site",
      projectsBody: "Each project links to the posts that came out of it.",
      skills: "Skills",
      team: (size: number) => `Team of ${size}`,
      cv: "Download CV",
      portfolio: "Portfolio",
    },
  },
} as const;

export function getStrings(locale: Locale) {
  return { ...getSharedStrings(locale), web: web[locale] };
}

export type Strings = ReturnType<typeof getStrings>;
