import type { Locale } from "@/lib/i18n";

// Chữ của trang Giới thiệu (/about): nói về SteelReed trước, người xây dựng ở cuối (chủ dự án chốt 26/11/2026).
// Số bài và số câu hỏi đếm lúc build, không ghi cứng. Hồ sơ người xây dựng nằm ở profile.ts.
export type AboutStep = { title: string; body: string; path: string };
// Ai mở được gì: khớp với Điều khoản (features/legal/content.ts) và Chính sách gói (features/pro/policy.ts).
export type AboutTier = { title: string; body: string };

const strings = {
  vi: {
    title: "Giới thiệu SteelReed",
    lead: (posts: number, questions: number) =>
      `SteelReed dạy Java backend từ số 0 tới lúc tự tin đi phỏng vấn: lộ trình sáu chặng, mỗi bài đều có chỗ tự viết code, thêm ${posts} bài viết đào sâu và ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc. Có phần miễn phí và gói trả phí, bằng tiếng Việt và tiếng Anh.`,
    metaDescription: "SteelReed là gì, dành cho ai, học theo cách nào và ai đứng sau: lộ trình Java backend từ số 0, bài viết, câu hỏi phỏng vấn và dự án thật.",
    forWhoTitle: "Dành cho ai",
    forWho: [
      "Người chưa viết dòng code nào, hoặc học rồi mà vẫn thấy mất gốc.",
      "Lập trình viên Java muốn hiểu vì sao một thứ chạy như vậy, không chỉ nhớ cách dùng.",
      "Người sắp phỏng vấn backend, cần ôn có hệ thống thay vì đọc lướt hàng trăm câu hỏi.",
      "Người cần trả lời phỏng vấn bằng tiếng Anh với từ ngữ đúng chuyên môn.",
    ],
    howTitle: "Học như thế nào",
    howLead: "Bắt đầu từ lộ trình. Các phần còn lại dùng khi bạn cần.",
    steps: [
      { title: "Đi theo lộ trình", body: "Sáu chặng, mỗi bài một ý: ví dụ nhỏ, máy làm gì bên trong, rồi tự viết và nộp bài. Mỗi chặng kết thúc bằng một thứ bạn tự làm ra.", path: "/roadmap/" },
      { title: "Đọc sâu thêm", body: "Mỗi bài viết một chủ đề, đi từ vấn đề tới cơ chế bên dưới, có sơ đồ và code chạy được. Đầu bài ghi cần biết gì trước.", path: "/posts/" },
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
    freeTitle: "Miễn phí và trả phí",
    free: [
      { title: "Không cần tài khoản", body: "Đọc trọn bài viết miễn phí, phần đầu bài Pro và trả lời ngắn của câu hỏi miễn phí." },
      { title: "Tài khoản miễn phí", body: "Đọc đủ đáp án câu miễn phí, chạy mọi mô phỏng, làm bài tập miễn phí, dùng thử vài nội dung Pro mỗi ngày và lưu tiến độ trên mọi máy." },
      { title: "Pro", body: "Thêm đáp án câu Pro, bài viết Pro, phỏng vấn thử và bài tập Pro." },
      { title: "Pro Max", body: "Mọi thứ của Pro, thêm câu chỉ có ở Pro Max, mọi bài Review PR và mọi sự cố production." },
      { title: "Sổ tay", body: "Mua từng cuốn, trọn bộ hoặc trong combo. Gói Pro và Pro Max không gồm sổ tay." },
    ] satisfies AboutTier[],
    noAds: "Không quảng cáo, không bán dữ liệu.",
    policyLink: "Xem chính sách gói & nâng cấp",
    nameTitle: "SteelReed nghĩa là gì",
    nameBody: "Steel là thép, reed là cây sậy. Gió thổi thì cây sậy cong xuống rồi lại đứng lên. Đi phỏng vấn cũng vậy: rớt thì ôn lại, rồi đi tiếp.",
    contactTitle: "Liên hệ",
    contactBody: "Góp ý nội dung, báo lỗi hay hợp tác, gửi email cho SteelReed.",
  },
  en: {
    title: "About SteelReed",
    lead: (posts: number, questions: number) =>
      `SteelReed teaches Java backend from zero until you are ready for interviews: a six-stage path where every lesson has you write code, plus ${posts} deeper articles and ${questions} interview questions with spaced repetition. Part of it is free, the rest is in paid plans, all in English and Vietnamese.`,
    metaDescription: "What SteelReed is, who it is for, how it works and who builds it: a Java backend path from zero, articles, interview questions and a real project.",
    forWhoTitle: "Who it's for",
    forWho: [
      "People who have never written code, or have studied it and still feel lost.",
      "Java developers who want to know why things work the way they do, not just how to call them.",
      "Anyone with a backend interview coming up who needs a system, not a list of hundreds of questions.",
      "Anyone who has to answer interviews in English with the right technical words.",
    ],
    howTitle: "How it works",
    howLead: "Start with the path. Use the rest when you need it.",
    steps: [
      { title: "Follow the path", body: "Six stages, one idea per lesson: a small example, what the machine does, then your own code to submit. Every stage ends with something you built.", path: "/roadmap/" },
      { title: "Go deeper", body: "One topic per article, from the problem down to the mechanism, with diagrams and runnable code. The top of each article says what to know first.", path: "/posts/" },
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
    freeTitle: "Free and paid",
    free: [
      { title: "No account", body: "Read free articles in full, the opening of Pro articles and the short answer of free questions." },
      { title: "Free account", body: "Read free answers in full, run every simulation, do the free exercises, try a few Pro items each day and keep your progress on every device." },
      { title: "Pro", body: "Adds Pro answers, Pro articles, mock interviews and Pro exercises." },
      { title: "Pro Max", body: "Everything in Pro, plus the questions only in Pro Max, every Review PR exercise and every production incident." },
      { title: "Notebooks", body: "Bought one by one, as a full set or in the combo. Pro and Pro Max do not include them." },
    ] satisfies AboutTier[],
    noAds: "No ads, no selling your data.",
    policyLink: "See the plan & upgrade policy",
    nameTitle: "What SteelReed means",
    nameBody: "Steel, and a reed: the plant that bends in the wind, then stands back up. Interviews are like that too: if one goes badly, review and go to the next one.",
    contactTitle: "Contact",
    contactBody: "Content feedback, bug reports or partnerships: email SteelReed.",
  },
};

export type AboutStrings = (typeof strings)["vi"];

export function aboutStrings(locale: Locale): AboutStrings {
  return strings[locale];
}
