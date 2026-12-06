import type { Locale } from "@/lib/i18n";

// Chữ của trang Hôm nay. Tên trang và câu dẫn là thông điệp chính của SteelReed (chủ dự án chốt 26/11/2026);
// số câu hỏi đếm từ bộ câu phỏng vấn lúc build (interviewTotal), không ghi cứng.
const strings = {
  vi: {
    title: "Hiểu tận gốc Java backend. Trả lời phỏng vấn tự tin.",
    lead: (questions: number) => `Bài viết đi thẳng vào bản chất, ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc, dự án thật để tự tay làm. Miễn phí, tiếng Việt và tiếng Anh.`,
    reading: "Đọc tiếp",
    readingEmpty: "Chưa đọc dở bài nào. Lộ trình ôn chỉ bài nền cho từng bước.",
    readingStart: "Mở lộ trình ôn",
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
    guest: {
      signUp: "Tạo tài khoản miễn phí",
      tryIt: "Đọc thử",
      label: "Có gì trong SteelReed",
      points: (questions: number) => [
        { title: `${questions} câu hỏi phỏng vấn, Junior lên Senior`, body: "Mỗi câu có thẻ chốt trả lời gọn trong 30 giây, rồi phần giải thích sâu." },
        { title: "Ôn lại đúng lúc sắp quên", body: "Lịch nhắc kiểu lặp lại ngắt quãng (spaced repetition) báo câu nào cần ôn hôm nay." },
        { title: "Mô phỏng hệ thống chạy từng bước", body: "Xem request đi qua cache, queue, database ra sao, từng bước một." },
      ],
    },
  },
  en: {
    title: "Understand Java backend at the root. Answer interviews with confidence.",
    lead: (questions: number) => `Focused articles, ${questions} interview questions with spaced repetition, and a real project to build. Free, in English and Vietnamese.`,
    reading: "Continue reading",
    readingEmpty: "Nothing half-read yet. The study path points to the background posts for each step.",
    readingStart: "Open the study path",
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
    guest: {
      signUp: "Create a free account",
      tryIt: "Try it first",
      label: "What's inside SteelReed",
      points: (questions: number) => [
        { title: `${questions} interview questions, Junior to Senior`, body: "Every question has a 30-second answer card, then a deeper explanation." },
        { title: "Review right before you forget", body: "Spaced repetition tells you which questions are due today." },
        { title: "Step-by-step system simulations", body: "Watch a request move through cache, queue and database, one step at a time." },
      ],
    },
  },
};

export type TodayStrings = (typeof strings)["vi"];

export function todayStrings(locale: Locale): TodayStrings {
  return strings[locale];
}
