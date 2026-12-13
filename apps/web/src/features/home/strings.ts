import type { Locale } from "@/lib/i18n";

// Chữ của trang Hôm nay. Tên trang và câu dẫn là thông điệp chính của SteelReed (chủ dự án chốt 26/11/2026);
// số câu hỏi đếm từ bộ câu phỏng vấn lúc build (interviewTotal), không ghi cứng.
const strings = {
  vi: {
    title: "Gõ câu trả lời, xem mình thiếu ý nào trước khi vào phòng phỏng vấn",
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
    eyebrow: (questions: number) => `${questions} câu Java backend · Junior tới Senior`,
    heroLead: "Mỗi câu có đáp án chuẩn. AI chấm theo đáp án đó, chỉ ra ý còn thiếu và hỏi xoáy thêm một câu như người phỏng vấn.",
    tryGrading: "Thử chấm một câu",
    levelTest: "Làm bài test 10 phút",
    // Phiếu chấm ở hero: lấy nguyên từ một lượt Phỏng vấn với AI chấm thật (câu ci-cd, 12/12/2026).
    sheet: {
      label: "Phiếu chấm mẫu của Phỏng vấn với AI chấm",
      where: "ci-cd · câu 1/5",
      quota: "còn 27/30 lượt",
      question: "Làm sao để một PR làm hỏng build không thể merge vào main?",
      answer: "bật branch protection cho main, bắt buộc CI xanh mới được merge, cấm push thẳng lên main",
      score: "8/10",
      verdict: "đạt",
      covered: ["bật branch protection cho main", "CI xanh là required check"],
      missing: ["luật cấm push áp dụng cả admin", "merge queue để test bản đã gộp"],
      followLabel: "câu hỏi xoáy",
      follow: "Hai PR đều xanh mà merge xong main lại đỏ. Chuyện gì đã xảy ra?",
    },
    strip: {
      duel: ["Đấu nhanh", "1v1, 5 câu"],
      notebook: (price: string | null) => ["Sổ tay", price ? `từ ${price}` : "theo chủ đề"],
      plan: ["Lộ trình", "theo ngày phỏng vấn"],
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
    title: "Type your answer and see what you missed before the real interview",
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
    eyebrow: (questions: number) => `${questions} Java backend questions · Junior to Senior`,
    heroLead: "Every question has a reference answer. The AI grades against it, points out what you missed and asks one follow-up, like an interviewer would.",
    tryGrading: "Try grading one answer",
    levelTest: "Take the 10-minute test",
    sheet: {
      label: "Sample grading from the AI-graded mock interview",
      where: "ci-cd · question 1/5",
      quota: "27/30 gradings left",
      question: "How do you stop a PR that breaks the build from being merged into main?",
      answer: "turn on branch protection for main, require green CI before merging, block direct pushes to main",
      score: "8/10",
      verdict: "passed",
      covered: ["branch protection on main", "green CI as a required check"],
      missing: ["the push ban also applies to admins", "a merge queue to test the merged result"],
      followLabel: "follow-up",
      follow: "Both PRs were green, yet main went red after merging. What happened?",
    },
    strip: {
      duel: ["Quick duel", "1v1, 5 questions"],
      notebook: (price: string | null) => ["Notebooks", price ? `from ${price}` : "by topic"],
      plan: ["Study plan", "built around your interview date"],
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
