import type { Locale } from "@/lib/i18n";

// Chữ của trang Đã lưu và trang Tiến độ (cần đăng nhập). Chữ của nút Lưu nằm trong save-button.tsx, vì nút đó có trên
// trang công khai và không được kéo chữ của phần cần đăng nhập vào JS công khai (check:gate kiểm).
const strings = {
  vi: {
    saved: {
      title: "Đã lưu",
      unit: (count: number): string => (count ? "mục để đọc lại" : "mục đã lưu"),
      filterLabel: "Lọc theo loại",
      showAll: "Hiện tất cả",
      lead: "Bài viết và câu hỏi bạn đánh dấu để quay lại.",
      filters: { all: "Tất cả", post: "Bài viết", question: "Câu hỏi phỏng vấn" },
      kindCount: (count: number) => `${count} mục`,
      kind: { post: "Bài viết", question: "Câu hỏi" },
      savedOn: (date: string) => `Lưu ${date}`,
      remove: "Bỏ lưu",
      removed: (title: string) => `Đã bỏ lưu “${title}”`,
      undo: "Hoàn tác",
      questionsFailed: "Chưa tải được tên các câu hỏi đã lưu.",
      retry: "Thử lại",
      removeLabel: (title: string) => `Bỏ lưu: ${title}`,
      emptyBody: "Bấm Lưu ở đầu một bài viết hay một câu hỏi phỏng vấn để giữ lại đọc sau.",
      emptyFilter: "Không có mục nào thuộc loại này.",
      posts: "Xem bài viết",
      interview: "Xem câu hỏi phỏng vấn",
    },
    progress: {
      lead: "Tổng quan việc học, tính trên trình duyệt này và tài khoản của bạn.",
      streakUnit: (() => "ngày học liên tiếp") as (count: number) => string,
      keepStreak: (streak: number): string => (streak ? "Hôm nay học 1 câu để giữ chuỗi." : "Học 1 câu để bắt đầu chuỗi."),
      today: "Hôm nay",
      todayParts: (cards: number, topics: number, interviews: number) => {
        const parts = [cards && `${cards} câu ôn`, topics && `${topics} bài`, interviews && `${interviews} câu phỏng vấn thử`].filter(Boolean);
        return parts.length ? parts.join(", ") : "Chưa học gì";
      },
      lastDays: "14 ngày gần đây",
      dayCount: (date: string, count: number) => `${date}: ${count ? `${count} việc` : "không học"}`,
      roadmap: "Bài đã đọc theo chặng",
      stagePart: (title: string, read: number, total: number) => `${title}: đã đọc ${read} trên ${total} bài`,
      unit: (total: number) => `/ ${total} bài`,
      questionsLearned: (learned: number, total: number) => `Đã học ${learned}/${total} câu`,
      settings: "Tài khoản và cài đặt",
      roadmapSummary: (read: number, total: number) => `Đã đọc ${read}/${total} bài`,
      interview: "Câu hỏi phỏng vấn",
      mock: "Phỏng vấn thử",
      mockSummary: (count: number, average: string) => (count ? `${count} câu đã chấm, trung bình ${average}/5` : "Chưa làm lượt nào"),
      labs: "Bài tập MiniWallet",
      labsSummary: (done: number, total: number) => `Xong ${done}/${total} bài`,
      labsDoing: (count: number) => (count ? `${count} bài đang làm` : ""),
      openQuestions: "Xem câu hỏi",
      openLabs: "Xem bài tập",
      emptyBody: "Ôn một câu hỏi hoặc đọc một bài, tiến độ của bạn sẽ hiện ở trang này.",
      startReview: (due: number) => (due ? `Ôn ${due} câu đến hạn` : "Ôn câu hỏi"),
    },
  },
  en: {
    saved: {
      title: "Saved",
      unit: (count: number): string => (count === 1 ? "item to come back to" : count ? "items to come back to" : "saved items"),
      filterLabel: "Filter by type",
      showAll: "Show all",
      lead: "Posts and questions you marked to come back to.",
      filters: { all: "All", post: "Posts", question: "Interview questions" },
      kindCount: (count: number) => `${count} ${count === 1 ? "item" : "items"}`,
      kind: { post: "Post", question: "Question" },
      savedOn: (date: string) => `Saved ${date}`,
      remove: "Remove",
      removed: (title: string) => `Removed “${title}”`,
      undo: "Undo",
      questionsFailed: "Couldn't load the titles of your saved questions.",
      retry: "Try again",
      removeLabel: (title: string) => `Remove from saved: ${title}`,
      emptyBody: "Press Save at the top of a post or an interview question to keep it for later.",
      emptyFilter: "Nothing of this type.",
      posts: "Browse posts",
      interview: "Browse interview questions",
    },
    progress: {
      lead: "An overview of your study, from this browser and your account.",
      streakUnit: (count: number): string => (count === 1 ? "day in a row" : "days in a row"),
      keepStreak: (streak: number): string => (streak ? "Study 1 question today to keep your streak." : "Study 1 question to start a streak."),
      today: "Today",
      todayParts: (cards: number, topics: number, interviews: number) => {
        const parts = [cards && `${cards} reviewed`, topics && `${topics} ${topics === 1 ? "post" : "posts"}`, interviews && `${interviews} mock answers`].filter(Boolean);
        return parts.length ? parts.join(", ") : "Nothing yet";
      },
      lastDays: "Last 14 days",
      dayCount: (date: string, count: number) => `${date}: ${count ? `${count} done` : "no study"}`,
      roadmap: "Posts read by stage",
      stagePart: (title: string, read: number, total: number) => `${title}: ${read} of ${total} posts read`,
      unit: (total: number) => `/ ${total}`,
      questionsLearned: (learned: number, total: number) => `${learned} of ${total} questions learned`,
      settings: "Account and settings",
      roadmapSummary: (read: number, total: number) => `${read} of ${total} posts read`,
      interview: "Interview questions",
      mock: "Mock interview",
      mockSummary: (count: number, average: string) => (count ? `${count} scored, average ${average}/5` : "No sessions yet"),
      labs: "MiniWallet exercises",
      labsSummary: (done: number, total: number) => `${done} of ${total} done`,
      labsDoing: (count: number) => (count ? `${count} in progress` : ""),
      openQuestions: "See questions",
      openLabs: "See exercises",
      emptyBody: "Study one question or read one post and your progress shows up on this page.",
      startReview: (due: number) => (due ? `Review ${due} due ${due === 1 ? "question" : "questions"}` : "Review questions"),
    },
  },
};

export type MeStrings = (typeof strings)["vi"];

export function meStrings(locale: Locale): MeStrings {
  return strings[locale];
}
