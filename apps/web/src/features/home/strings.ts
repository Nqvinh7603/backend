import type { Locale } from "@/lib/i18n";

// Chữ của trang Hôm nay. Tên trang và câu dẫn là thông điệp chính của SteelReed (chủ dự án chốt 26/11/2026);
// số câu hỏi đếm từ bộ câu phỏng vấn lúc build (interviewTotal), không ghi cứng.
const strings = {
  vi: {
    title: "Hệ thống hỏng chỗ nào, phỏng\u00a0vấn hỏi chỗ đó",
    lead: (questions: number) => `Học Java backend từ dòng code đầu tiên tới API chạy trên mạng: bấm từng dòng để thấy máy làm gì, tự viết và nộp ngay trên web. Có gốc rồi thì ôn ${questions} câu hỏi phỏng vấn. Tiếng Việt và tiếng Anh.`,
    reading: "Đọc tiếp",
    readingEmpty: "Chưa đọc dở bài nào. Lộ trình cho biết nên học bài nào trước.",
    readingStart: "Mở lộ trình",
    percent: (value: number) => `Đã đọc ${value}%`,
    due: (count: number) => (count ? `${count} câu đến hạn hôm nay` : "Không có câu nào đến hạn"),
    unseen: (count: number) => `${count} câu chưa học`,
    reviewAction: "Ôn lại",
    labStep: (index: number, total: number) => `Bước ${index}/${total}`,
    labDone: "Đã xong mọi bài tập hiện có.",
    labAction: "Làm tiếp",
    eyebrow: (questions: number) => `${questions} câu Java backend, Junior tới Senior`,
    heroLead: "Bấm vào một khối để tắt nó, xem tải dồn đi đâu, rồi đọc câu phỏng vấn hỏi về đúng chỗ đó.",
    stage: {
      label: "Mô phỏng một hệ thống bán hàng",
      kill: (name: string) => `Tắt ${name}`,
      revive: (name: string) => `Bật lại ${name}`,
      latency: "Thời gian phản hồi (p95)",
      errors: "Request lỗi",
      backlog: "Đơn đang chờ",
      pick: "Chọn một sự cố",
      pause: "Tạm dừng mô phỏng",
      play: "Tự chạy tiếp",
      read: "Đọc câu này",
      hint: "Bấm vào một khối để tắt nó",
      note: "Mô phỏng, số liệu minh hoạ",
    },
    levelTest: "Làm bài test 20 phút",
    // Khách: bài thử không cần đăng nhập.
    quickTest: "Thử 8 câu trắc nghiệm",
    quickTestNote: "Khoảng 3 phút, không cần đăng nhập, có kết quả ngay.",
    topicsTitle: "Câu hỏi phỏng vấn Java backend theo chủ đề",
    topicsAll: (groups: number) => `Xem cả ${groups} nhóm`,
    questionUnit: "câu hỏi",
  },
  en: {
    title: "Interviewers ask about the part that breaks",
    lead: (questions: number) => `Learn Java backend from your first line of code to an API running online: step through each line, write your own and submit it here. Then prepare with ${questions} interview questions. In English and Vietnamese.`,
    reading: "Continue reading",
    readingEmpty: "Nothing half-read yet. The path shows which lesson comes first.",
    readingStart: "Open the path",
    percent: (value: number) => `${value}% read`,
    due: (count: number) => (count ? `${count} ${count === 1 ? "question" : "questions"} due today` : "Nothing due today"),
    unseen: (count: number) => `${count} not studied yet`,
    reviewAction: "Review",
    labStep: (index: number, total: number) => `Step ${index} of ${total}`,
    labDone: "All current exercises are done.",
    labAction: "Continue",
    eyebrow: (questions: number) => `${questions} Java backend questions, Junior to Senior`,
    heroLead: "Click a block to kill it, watch where the load goes, then read the interview question about that exact spot.",
    stage: {
      label: "Simulation of a small shop system",
      kill: (name: string) => `Kill ${name}`,
      revive: (name: string) => `Bring ${name} back`,
      latency: "Response time (p95)",
      errors: "Failed",
      backlog: "Orders waiting",
      pick: "Pick a failure",
      pause: "Pause the simulation",
      play: "Resume autoplay",
      read: "Read this question",
      hint: "Tap a block to kill it",
      note: "A simulation with example numbers",
    },
    levelTest: "Take the 20-minute test",
    quickTest: "Try 8 quick questions",
    quickTestNote: "About 3 minutes, no login, result right away.",
    topicsTitle: "Java backend interview questions by topic",
    topicsAll: (groups: number) => `See all ${groups} groups`,
    questionUnit: "questions",
  },
};

export type TodayStrings = (typeof strings)["vi"];

export function todayStrings(locale: Locale): TodayStrings {
  return strings[locale];
}
