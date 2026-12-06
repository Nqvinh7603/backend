import type { Locale } from "@/lib/i18n";

// Chữ của trang Hôm nay. Tên trang và câu dẫn là thông điệp chính của SteelReed (chủ dự án chốt 26/11/2026);
// số câu hỏi đếm từ bộ câu phỏng vấn lúc build (interviewTotal), không ghi cứng.
const strings = {
  vi: {
    title: "Hiểu tận gốc Java backend. Trả lời phỏng vấn tự tin.",
    lead: (questions: number) => `Bài viết đi thẳng vào bản chất, ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc, dự án thật để tự tay làm. Miễn phí, tiếng Việt và tiếng Anh.`,
    reading: "Đọc tiếp",
    readingEmpty: "Chưa đọc dở bài nào. Lộ trình chỉ bài nền cho từng bước.",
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
    eyebrow: (questions: number, posts: number) => `${questions} câu hỏi · ${posts} bài · 2 ngôn ngữ`,
    heroLead: "Mỗi câu có thẻ chốt 30 giây, lịch nhắc ôn và mô phỏng chạy từng bước. Miễn phí.",
    guest: {
      signUp: "Tạo tài khoản miễn phí",
      tryIt: "Thử một câu",
    },
    // Thẻ chốt mẫu ở hero: một câu cố định (HashMap), bấm vào là mở đúng câu đó.
    sample: {
      label: "Thẻ chốt mẫu",
      topic: "Collections · Mid",
      kind: "Thẻ chốt 30 giây",
      question: "HashMap hoạt động bên trong thế nào?",
      points: ["Mảng bucket, index = hash(key) & (n − 1).", "Trùng bucket thì nối list, từ 8 phần tử thành cây đỏ đen.", "Vượt 0,75 tải thì resize gấp đôi."],
      ask: "Nhớ chưa?",
      again: "Chưa",
      got: "Nhớ rồi",
    },
    topicsTitle: "Chọn chủ đề để bắt đầu",
    topicsAll: (groups: number) => `Xem cả ${groups} nhóm`,
    questionCount: (count: number) => `${count} câu`,
    waysTitle: "Ba cách học",
    ways: (questions: number) => [
      { kicker: "Phỏng vấn", title: "Thẻ chốt + giải thích sâu", body: `${questions} câu, Junior lên Senior.` },
      { kicker: "Mô phỏng", title: "Mô phỏng chạy từng bước", body: "Request đi qua cache, queue, DB." },
      { kicker: "Bài tập", title: "Dự án thật để tự làm", body: "MiniWallet, từ API tới deploy." },
    ],
  },
  en: {
    title: "Understand Java backend at the root. Answer interviews with confidence.",
    lead: (questions: number) => `Focused articles, ${questions} interview questions with spaced repetition, and a real project to build. Free, in English and Vietnamese.`,
    reading: "Continue reading",
    readingEmpty: "Nothing half-read yet. The roadmap points to the background posts for each step.",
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
    eyebrow: (questions: number, posts: number) => `${questions} questions · ${posts} posts · 2 languages`,
    heroLead: "Every question has a 30-second key card, a review schedule and step-by-step simulations. Free.",
    guest: {
      signUp: "Create a free account",
      tryIt: "Try a question",
    },
    sample: {
      label: "Sample key card",
      topic: "Collections · Mid",
      kind: "30-second key card",
      question: "How does HashMap work internally?",
      points: ["An array of buckets, index = hash(key) & (n − 1).", "Collisions chain into a list, which turns into a red-black tree at 8 entries.", "Past a 0.75 load factor the table doubles."],
      ask: "Got it?",
      again: "Not yet",
      got: "Got it",
    },
    topicsTitle: "Pick a topic to start",
    topicsAll: (groups: number) => `See all ${groups} groups`,
    questionCount: (count: number) => `${count} ${count === 1 ? "question" : "questions"}`,
    waysTitle: "Three ways to learn",
    ways: (questions: number) => [
      { kicker: "Interview", title: "Key cards + deep dives", body: `${questions} questions, Junior to Senior.` },
      { kicker: "Simulations", title: "Step-by-step simulations", body: "A request through cache, queue and DB." },
      { kicker: "Exercises", title: "A real project to build", body: "MiniWallet, from API to deploy." },
    ],
  },
};

export type TodayStrings = (typeof strings)["vi"];

export function todayStrings(locale: Locale): TodayStrings {
  return strings[locale];
}
