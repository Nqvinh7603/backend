import type { Locale } from "@/lib/i18n";

// Chữ của trang Đã lưu và trang Tiến độ (cần đăng nhập). Chữ của nút Lưu nằm trong save-button.tsx, vì nút đó có trên
// trang công khai và không được kéo chữ của phần cần đăng nhập vào JS công khai (check:gate kiểm).
const strings = {
  vi: {
    saved: {
      lead: "Bài viết và câu hỏi bạn đánh dấu để quay lại.",
      filters: { all: "Tất cả", post: "Bài viết", question: "Câu hỏi phỏng vấn" },
      kind: { post: "Bài viết", question: "Câu hỏi" },
      savedOn: (date: string) => `Lưu ${date}`,
      remove: "Bỏ lưu",
      removed: (title: string) => `Đã bỏ lưu “${title}”`,
      undo: "Hoàn tác",
      questionsFailed: "Chưa tải được tên các câu hỏi đã lưu.",
      retry: "Thử lại",
      removeLabel: (title: string) => `Bỏ lưu: ${title}`,
      count: (count: number) => `${count} mục`,
      emptyTitle: "Chưa lưu gì",
      emptyBody: "Bấm Lưu ở đầu một bài viết hay một câu hỏi phỏng vấn để giữ lại đọc sau.",
      emptyFilter: "Không có mục nào thuộc loại này.",
      posts: "Xem bài viết",
      interview: "Mở Phỏng vấn",
    },
    progress: {
      lead: "Tổng quan việc học, tính trên trình duyệt này và tài khoản của bạn.",
      streak: "Chuỗi ngày học",
      days: (count: number) => `${count} ngày`,
      today: "Hôm nay",
      todayParts: (cards: number, topics: number, interviews: number) => {
        const parts = [cards && `${cards} câu ôn`, topics && `${topics} bài`, interviews && `${interviews} câu phỏng vấn thử`].filter(Boolean);
        return parts.length ? parts.join(" · ") : "Chưa học gì";
      },
      lastDays: "14 ngày gần đây",
      dayActive: (date: string) => `${date}: có học`,
      dayIdle: (date: string) => `${date}: không học`,
      roadmap: "Bài đã đọc theo chặng",
      roadmapSummary: (read: number, total: number) => `Đã đọc ${read}/${total} bài`,
      interview: "Phỏng vấn",
      learned: "Câu đã học",
      due: "Đến hạn ôn",
      mock: "Phỏng vấn thử",
      mockSummary: (count: number, average: string) => (count ? `${count} câu đã chấm · TB ${average}/5` : "Chưa làm lượt nào"),
      labs: "Bài tập",
      labsSummary: (done: number, total: number) => `Xong ${done}/${total} bài`,
      labsDoing: (count: number) => (count ? `${count} bài đang làm` : ""),
      open: "Mở",
      emptyTitle: "Chưa có tiến độ",
      emptyBody: "Ôn vài câu hỏi theo lộ trình ôn hay đọc một bài, số liệu sẽ hiện ở đây.",
      startRoadmap: "Mở lộ trình ôn",
      startReview: "Ôn câu hỏi",
    },
  },
  en: {
    saved: {
      lead: "Posts and questions you marked to come back to.",
      filters: { all: "All", post: "Posts", question: "Interview questions" },
      kind: { post: "Post", question: "Question" },
      savedOn: (date: string) => `Saved ${date}`,
      remove: "Remove",
      removed: (title: string) => `Removed “${title}”`,
      undo: "Undo",
      questionsFailed: "Couldn't load the titles of your saved questions.",
      retry: "Try again",
      removeLabel: (title: string) => `Remove from saved: ${title}`,
      count: (count: number) => `${count} ${count === 1 ? "item" : "items"}`,
      emptyTitle: "Nothing saved yet",
      emptyBody: "Press Save at the top of a post or an interview question to keep it for later.",
      emptyFilter: "Nothing of this type.",
      posts: "Browse posts",
      interview: "Open Interview",
    },
    progress: {
      lead: "An overview of your study, from this browser and your account.",
      streak: "Study streak",
      days: (count: number) => `${count} ${count === 1 ? "day" : "days"}`,
      today: "Today",
      todayParts: (cards: number, topics: number, interviews: number) => {
        const parts = [cards && `${cards} reviewed`, topics && `${topics} ${topics === 1 ? "post" : "posts"}`, interviews && `${interviews} mock answers`].filter(Boolean);
        return parts.length ? parts.join(" · ") : "Nothing yet";
      },
      lastDays: "Last 14 days",
      dayActive: (date: string) => `${date}: studied`,
      dayIdle: (date: string) => `${date}: no study`,
      roadmap: "Posts read by stage",
      roadmapSummary: (read: number, total: number) => `${read} of ${total} posts read`,
      interview: "Interview",
      learned: "Learned",
      due: "Due for review",
      mock: "Mock interview",
      mockSummary: (count: number, average: string) => (count ? `${count} scored · avg ${average}/5` : "No sessions yet"),
      labs: "Exercises",
      labsSummary: (done: number, total: number) => `${done} of ${total} done`,
      labsDoing: (count: number) => (count ? `${count} in progress` : ""),
      open: "Open",
      emptyTitle: "No progress yet",
      emptyBody: "Study a few questions on the study path or read a post and your numbers show up here.",
      startRoadmap: "Open the study path",
      startReview: "Review questions",
    },
  },
};

export type MeStrings = (typeof strings)["vi"];

export function meStrings(locale: Locale): MeStrings {
  return strings[locale];
}
