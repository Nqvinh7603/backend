import type { Locale } from "@/lib/i18n";

// Chữ của trang Giới thiệu (/about): nói về SteelReed trước, người xây dựng ở cuối (chủ dự án chốt 26/11/2026).
// Số bài và số câu hỏi đếm lúc build, không ghi cứng. Hồ sơ người xây dựng nằm ở profile.ts.
export type AboutStep = { title: string; body: string; path: string };

const strings = {
  vi: {
    title: "Giới thiệu SteelReed",
    lead: (posts: number, questions: number) =>
      `SteelReed là nơi ôn Java backend để đi phỏng vấn: ${posts} bài viết đi thẳng vào bản chất, ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc, mô phỏng hệ thống và một dự án thật để tự tay làm. Miễn phí, tiếng Việt và tiếng Anh.`,
    metaDescription: "SteelReed là gì, dành cho ai, học theo cách nào và ai đứng sau: bài viết, câu hỏi phỏng vấn ôn theo lịch nhắc, mô phỏng và dự án thật.",
    forWhoTitle: "Dành cho ai",
    forWho: [
      "Lập trình viên Java muốn hiểu vì sao một thứ chạy như vậy, không chỉ nhớ cách dùng.",
      "Người sắp phỏng vấn backend, cần ôn có hệ thống thay vì đọc lướt hàng trăm câu hỏi.",
      "Người cần trả lời phỏng vấn bằng tiếng Anh với từ ngữ đúng chuyên môn.",
    ],
    howTitle: "Học như thế nào",
    howLead: "Năm bước, mỗi bước dựa trên bước trước.",
    steps: [
      { title: "Đọc bài", body: "Mỗi bài một chủ đề, đi từ vấn đề tới cơ chế bên dưới, có sơ đồ và code chạy được. Lộ trình tám chặng cho biết nên đọc gì trước.", path: "/roadmap/" },
      { title: "Ôn câu hỏi theo lịch nhắc", body: "Câu hỏi phỏng vấn theo chủ đề, mỗi câu có trả lời ngắn, giải thích sâu và mẹo trả lời. Câu nào nhớ rồi thì lâu mới hỏi lại, câu nào quên thì hỏi sớm.", path: "/interview/" },
      { title: "Luyện tiếng Anh phỏng vấn", body: "Thuật ngữ và câu mẫu rút từ chính các bài, để nói đúng chữ khi phỏng vấn bằng tiếng Anh.", path: "/vocab/" },
      { title: "Chạy mô phỏng", body: "Xem một request đi qua gateway, cache, database, Kafka từng bước, thay vì chỉ đọc mô tả.", path: "/architecture/" },
      { title: "Tự tay làm dự án", body: "Dựng ví điện tử MiniWallet qua từng bài tập: nhiệm vụ, các bước, kết quả cần thấy và cách thử phá.", path: "/project/" },
    ] satisfies AboutStep[],
    differentTitle: "Khác ở đâu",
    different: [
      { title: "Đi tới gốc", body: "Bài giải thích cơ chế và đánh đổi, không dừng ở cách dùng API." },
      { title: "Từ việc thật", body: "Nhiều bài bắt đầu từ một sự cố ở dự án thanh toán, chữ ký số, SaaS đang chạy." },
      { title: "Học xong là nhớ", body: "Đọc, ôn theo lịch, làm tay: ba lần gặp cùng một ý ở ba dạng khác nhau." },
    ],
    freeTitle: "Miễn phí",
    free: "Mọi bài viết đọc được không cần tài khoản. Tạo tài khoản (miễn phí) để mở phần luyện và lưu tiến độ trên mọi máy. Không quảng cáo, không bán dữ liệu.",
    builtByTitle: "Người xây dựng",
    builtBy: "SteelReed do một kỹ sư backend xây dựng và viết nội dung.",
    experience: "Kinh nghiệm",
    present: "nay",
    cv: "Tải CV",
    portfolio: "Portfolio",
    references: "Nguồn tham khảo",
    open: "Mở",
  },
  en: {
    title: "About SteelReed",
    lead: (posts: number, questions: number) =>
      `SteelReed is a place to prepare Java backend interviews: ${posts} focused articles, ${questions} interview questions with spaced repetition, system simulations and a real project to build. Free, in English and Vietnamese.`,
    metaDescription: "What SteelReed is, who it is for, how it works and who builds it: articles, spaced-repetition interview questions, simulations and a real project.",
    forWhoTitle: "Who it's for",
    forWho: [
      "Java developers who want to know why things work the way they do, not just how to call them.",
      "Anyone with a backend interview coming up who needs a system, not a list of hundreds of questions.",
      "Anyone who has to answer interviews in English with the right technical words.",
    ],
    howTitle: "How it works",
    howLead: "Five steps, each building on the one before.",
    steps: [
      { title: "Read the articles", body: "One topic per article, from the problem down to the mechanism, with diagrams and runnable code. An eight-stage roadmap tells you what to read first.", path: "/roadmap/" },
      { title: "Review questions on a schedule", body: "Interview questions by topic, each with a short answer, a deep dive and tips. What you know comes back rarely; what you forgot comes back soon.", path: "/interview/" },
      { title: "Practise interview English", body: "Terms and model sentences taken from the articles themselves, so you use the right words in an English interview.", path: "/vocab/" },
      { title: "Run the simulations", body: "Watch a request move through the gateway, cache, database and Kafka step by step instead of reading about it.", path: "/architecture/" },
      { title: "Build the project", body: "Build the MiniWallet e-wallet exercise by exercise: the task, the steps, what you should see and how to try breaking it.", path: "/project/" },
    ] satisfies AboutStep[],
    differentTitle: "What's different",
    different: [
      { title: "Down to the root", body: "Articles explain the mechanism and the trade-offs, not just the API." },
      { title: "From real work", body: "Many articles start from an incident in payment, digital-signature and SaaS systems running in production." },
      { title: "Built to stick", body: "Read, review on a schedule, build by hand: the same idea three times, in three forms." },
    ],
    freeTitle: "Free",
    free: "Every article can be read without an account. Create a free account to unlock practice and keep your progress on every device. No ads, no selling your data.",
    builtByTitle: "Built by",
    builtBy: "SteelReed is built and written by one backend engineer.",
    experience: "Experience",
    present: "Present",
    cv: "Download CV",
    portfolio: "Portfolio",
    references: "References",
    open: "Open",
  },
};

export type AboutStrings = (typeof strings)["vi"];

export function aboutStrings(locale: Locale): AboutStrings {
  return strings[locale];
}
