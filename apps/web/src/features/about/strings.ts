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
      `SteelReed dạy Java backend từ số 0 tới lúc tự tin đi phỏng vấn: lộ trình bảy chặng, mỗi bài đều có chỗ tự viết code, thêm ${posts} bài viết đào sâu và ${questions} câu hỏi phỏng vấn ôn theo lịch nhắc. Có phần miễn phí và gói trả phí, bằng tiếng Việt và tiếng Anh.`,
    metaDescription: "SteelReed là gì, dành cho ai, học theo cách nào và ai đứng sau: lộ trình Java backend từ số 0, bài viết, câu hỏi phỏng vấn và dự án thật.",
    forWhoTitle: "Dành cho ai",
    forWho: [
      "Người chưa viết dòng code nào, hoặc học rồi mà vẫn thấy mất gốc.",
      "Lập trình viên Java dùng được framework rồi, giờ muốn biết bên dưới nó làm gì.",
      "Người sắp phỏng vấn backend và không biết nên ôn gì trước.",
      "Người phải trả lời phỏng vấn bằng tiếng Anh.",
    ],
    howTitle: "Học như thế nào",
    howLead: "Bắt đầu từ lộ trình. Các phần còn lại dùng khi bạn cần.",
    steps: [
      { title: "Đi theo lộ trình", body: "Bảy chặng, mỗi bài một ý và có chỗ tự viết code. Hết một chặng là có một thứ chạy được do bạn làm.", path: "/roadmap/" },
      { title: "Đọc sâu thêm", body: "Khi muốn đào kỹ một chủ đề, ví dụ vì sao @Transactional không rollback, tìm bài về nó ở đây.", path: "/posts/" },
      { title: "Ôn câu hỏi theo lịch nhắc", body: "Câu nào bạn nhớ thì lâu mới hỏi lại, câu nào quên thì được hỏi lại sớm.", path: "/interview/" },
      { title: "Luyện tiếng Anh phỏng vấn", body: "Từ và câu mẫu lấy từ chính các bài bạn đã đọc.", path: "/vocab/" },
      { title: "Chạy mô phỏng", body: "Xem một request đi qua gateway, cache, database, Kafka. Bấm từng bước một, đoán bước sau rồi hãy bấm tiếp.", path: "/architecture/" },
      { title: "Tự tay làm dự án", body: "Dựng ví điện tử MiniWallet qua từng bài tập, làm xong thì thử phá nó.", path: "/project/" },
    ] satisfies AboutStep[],
    differentTitle: "Bài được soạn thế nào",
    different: [
      "Một bài thường mở đầu bằng một chuyện hỏng cụ thể: API trả 500, số dư lệch, job chạy hai lần. Từ đó lần ngược tới nguyên nhân, vì đi làm bạn cũng gặp lỗi trước rồi mới đi tìm kiến thức.",
      "Code Java trong lộ trình được chạy trên đúng phiên bản ghi trong bài trước khi đăng. Công nghệ đổi thì bài sửa theo.",
      "Thấy chỗ nào sai, khó hiểu hay đã cũ, bạn bấm nút báo lỗi ngay trên trang đó.",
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
      "Java developers who can use the frameworks and now want to know what happens underneath.",
      "Anyone with a backend interview coming up who isn't sure what to review first.",
      "Anyone who has to answer in English.",
    ],
    howTitle: "How it works",
    howLead: "Start with the path. Use the rest when you need it.",
    steps: [
      { title: "Follow the path", body: "Seven stages, one idea per lesson, and you write code in each. At the end of a stage you have something running that you made.", path: "/roadmap/" },
      { title: "Go deeper", body: "When you want to dig into one topic, such as why @Transactional did not roll back, look for its article here.", path: "/posts/" },
      { title: "Review questions on a schedule", body: "A question you remember stays away for a while. One you forgot comes back soon.", path: "/interview/" },
      { title: "Practise interview English", body: "Words and model sentences taken from the articles you have read.", path: "/vocab/" },
      { title: "Run the simulations", body: "Watch a request move through the gateway, cache, database and Kafka. Go one step at a time and guess the next one before you press Next.", path: "/architecture/" },
      { title: "Build the project", body: "Build the MiniWallet e-wallet one exercise at a time, then try to break it.", path: "/project/" },
    ] satisfies AboutStep[],
    differentTitle: "How the material is written",
    different: [
      "Most articles open with something that broke: an API returning 500, a balance that is off, a job that ran twice. They work back to the cause from there, because at work the error also comes first and the reading after.",
      "The Java code on the path is run on the version named in the lesson before it goes up. When the technology moves, the lesson is updated.",
      "If something is wrong, unclear or out of date, use the report button on that page.",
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
