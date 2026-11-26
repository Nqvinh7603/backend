import type { Locale } from "@/lib/i18n";

// Chữ của trang Hôm nay. Tên trang và câu dẫn là thông điệp chính của SteelReed (chủ dự án chốt 26/11/2026);
// số câu hỏi đếm từ bộ câu phỏng vấn lúc build (interviewTotal), không ghi cứng.
const strings = {
  vi: {
    title: "Hiểu tận gốc Java backend. Trả lời phỏng vấn tự tin.",
    lead: (questions: number) => `Bài viết đi thẳng vào bản chất, ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc, dự án thật để tự tay làm. Miễn phí, tiếng Việt và tiếng Anh.`,
    reading: "Đọc tiếp",
    readingEmpty: "Chưa đọc dở bài nào. Bắt đầu từ chặng đầu của lộ trình.",
    readingStart: "Mở lộ trình",
    percent: (value: number) => `Đã đọc ${value}%`,
    review: "Câu hỏi cần ôn",
    due: (count: number) => (count ? `${count} câu đến hạn hôm nay` : "Không có câu nào đến hạn"),
    unseen: (count: number) => `${count} câu chưa học`,
    reviewAction: "Ôn lại",
    lab: "Bài tập hôm nay",
    labStep: (index: number, total: number) => `Bước ${index}/${total}`,
    labDone: "Đã xong mọi bài tập hiện có.",
    labAction: "Làm tiếp",
    signIn: "Đăng nhập để lưu tiến độ trên mọi máy.",
  },
  en: {
    title: "Understand Java backend at the root. Answer interviews with confidence.",
    lead: (questions: number) => `Focused articles, ${questions} interview questions with spaced repetition, and a real project to build. Free, in English and Vietnamese.`,
    reading: "Continue reading",
    readingEmpty: "Nothing half-read yet. Start with the first stage of the roadmap.",
    readingStart: "Open the roadmap",
    percent: (value: number) => `${value}% read`,
    review: "Questions to review",
    due: (count: number) => (count ? `${count} ${count === 1 ? "question" : "questions"} due today` : "Nothing due today"),
    unseen: (count: number) => `${count} not studied yet`,
    reviewAction: "Review",
    lab: "Today's exercise",
    labStep: (index: number, total: number) => `Step ${index} of ${total}`,
    labDone: "All current exercises are done.",
    labAction: "Continue",
    signIn: "Sign in to keep your progress on every device.",
  },
};

export type TodayStrings = (typeof strings)["vi"];

export function todayStrings(locale: Locale): TodayStrings {
  return strings[locale];
}
