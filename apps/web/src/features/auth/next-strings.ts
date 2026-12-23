import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import type { Locale } from "@/lib/i18n";
import type { NextSection } from "./next-intent";

// Chữ của màn đăng ký / đăng nhập theo nơi khách định tới (next-intent.ts). title + lead cho màn đăng ký; login là dòng báo ở
// màn đăng nhập. Chỉ nói đúng thứ tài khoản miễn phí mở được; phần cần Pro thì ghi là Pro.
export type NextCopy = { title: string; lead: string; login: string };
export type Lock = "free" | "pro" | "proOnly" | "max";

const AI = AI_ANSWERS_PER_DAY.free;

const strings = {
  vi: {
    sections: {
      mock: { title: "Tạo tài khoản để phỏng vấn thử", lead: "Phỏng vấn thử bấm giờ là phần của Pro, tài khoản miễn phí có lượt thử mỗi ngày.", login: "Đăng nhập để vào phỏng vấn thử." },
      ai: { title: "Tạo tài khoản để AI chấm câu trả lời", lead: `Miễn phí ${AI} câu mỗi ngày. Bạn gõ câu trả lời, AI chấm theo đáp án và chỉ ra ý còn thiếu.`, login: "Đăng nhập để AI chấm câu trả lời của bạn." },
      reviewPr: { title: "Tạo tài khoản để làm Review PR", lead: "Đọc một PR do AI viết và tìm lỗi trong đó. Tài khoản miễn phí làm thử được 1 bài.", login: "Đăng nhập để làm bài Review PR." },
      incidentLabs: { title: "Tạo tài khoản để xử lý sự cố", lead: "Đọc log, số đo và code của một sự cố production giả lập rồi sửa. Tài khoản miễn phí làm thử được 1 lab.", login: "Đăng nhập để vào lab xử lý sự cố." },
      awsLabs: { title: "Tạo tài khoản để làm lab AWS", lead: "Thực hành trên AWS giả lập, không cần tài khoản AWS. Lab đầu tiên miễn phí.", login: "Đăng nhập để vào lab AWS." },
      duel: { title: "Tạo tài khoản để đấu 1v1", lead: "Hai người, cùng 5 câu trắc nghiệm Java backend. Đấu miễn phí.", login: "Đăng nhập để vào trận đấu." },
      book: { title: "Tạo tài khoản để đọc theo chương", lead: "Trang tóm tắt của các bài viết, xếp theo lộ trình. Đọc miễn phí khi có tài khoản.", login: "Đăng nhập để đọc theo chương." },
      plan: { title: "Tạo tài khoản để lập lộ trình ôn", lead: "Nhập ngày phỏng vấn, bạn nhận danh sách câu cần ôn cho từng ngày. Miễn phí.", login: "Đăng nhập để mở lộ trình ôn của bạn." },
      jd: { title: "Tạo tài khoản để lưu lịch ôn", lead: "Lịch từ JD của bạn đã xếp xong. Đăng ký xong là lịch có sẵn trong tài khoản, mỗi ngày mở ra thấy câu cần ôn. Miễn phí.", login: "Đăng nhập để lưu lịch ôn từ JD của bạn." },
    } satisfies Record<NextSection, NextCopy>,
    question: (title: string, lock: Lock): NextCopy => ({
      title: lock === "free" ? "Tạo tài khoản để xem đáp án" : "Tạo tài khoản để mở câu này",
      lead: {
        free: `Đáp án đầy đủ của câu “${title}” miễn phí khi có tài khoản.`,
        pro: `“${title}” là câu Pro. Tài khoản miễn phí được mở thử vài câu Pro mỗi ngày.`,
        proOnly: `“${title}” chỉ mở với gói Pro. Tạo tài khoản trước, rồi chọn gói ở trang câu hỏi.`,
        max: `“${title}” chỉ mở với gói Pro Max. Tạo tài khoản trước, rồi chọn gói ở trang câu hỏi.`,
      }[lock],
      login: `Đăng nhập để mở câu “${title}”.`,
    }),
    post: (title: string, lock: Lock): NextCopy => ({
      title: lock === "free" ? "Tạo tài khoản miễn phí" : "Tạo tài khoản để đọc tiếp",
      lead: {
        free: `Xong bạn quay lại bài “${title}”. Tài khoản nhớ bài đã đọc và nhắc ôn câu hỏi phỏng vấn theo lịch.`,
        pro: `“${title}” là bài Pro. Tài khoản miễn phí được đọc thử vài bài Pro mỗi ngày.`,
        proOnly: `“${title}” chỉ mở với gói Pro. Tạo tài khoản trước, rồi chọn gói ở cuối phần đọc thử.`,
        max: `“${title}” chỉ mở với gói Pro Max. Tạo tài khoản trước, rồi chọn gói ở cuối phần đọc thử.`,
      }[lock],
      login: `Đăng nhập để quay lại bài “${title}”.`,
    }),
    checkout: (plan: string, price: string | null, until: string | null): NextCopy => ({
      title: `Tạo tài khoản để mua ${plan}`,
      lead: `${price ? `${plan}: ${price}${until ? `, giá ưu đãi tới ${until}` : ""}. ` : ""}Tạo tài khoản xong bạn tới trang thanh toán, gói này đã được chọn sẵn.`,
      login: `Đăng nhập để thanh toán ${plan}${price ? `, ${price}${until ? ` (giá ưu đãi tới ${until})` : ""}` : ""}.`,
    }),
  },
  en: {
    sections: {
      mock: { title: "Create an account for a mock interview", lead: "Timed mock interviews are part of Pro. A free account gets a daily try.", login: "Sign in to start a mock interview." },
      ai: { title: "Create an account to get an answer graded", lead: `${AI} answers a day are free. You type an answer; the AI grades it against the reference and shows what you missed.`, login: "Sign in to have the AI grade your answer." },
      reviewPr: { title: "Create an account to review a PR", lead: "Read a PR written by AI and find what is wrong with it. A free account can try 1 exercise.", login: "Sign in to open the PR review exercise." },
      incidentLabs: { title: "Create an account to handle an incident", lead: "Read the logs, metrics and code of a simulated production incident, then fix it. A free account can try 1 lab.", login: "Sign in to open the incident lab." },
      awsLabs: { title: "Create an account to do an AWS lab", lead: "Practise on an emulated AWS, no AWS account needed. The first lab is free.", login: "Sign in to open the AWS lab." },
      duel: { title: "Create an account to play a 1v1 duel", lead: "Two players, the same 5 Java backend questions. Duels are free.", login: "Sign in to join the duel." },
      book: { title: "Create an account to read by chapter", lead: "Summary pages of the posts, in roadmap order. Free to read with an account.", login: "Sign in to read by chapter." },
      plan: { title: "Create an account to build a study plan", lead: "Enter your interview date and get the questions to review each day. Free.", login: "Sign in to open your study plan." },
      jd: { title: "Create an account to save your plan", lead: "Your plan from the job ad is ready. Sign up and it is in your account, with the questions to review each day. Free.", login: "Sign in to save the plan from your job ad." },
    } satisfies Record<NextSection, NextCopy>,
    question: (title: string, lock: Lock): NextCopy => ({
      title: lock === "free" ? "Create an account to see the answer" : "Create an account to open this question",
      lead: {
        free: `The full answer to “${title}” is free with an account.`,
        pro: `“${title}” is a Pro question. A free account can try a few Pro questions each day.`,
        proOnly: `“${title}” opens with Pro only. Create an account first, then pick a plan on the question page.`,
        max: `“${title}” opens with Pro Max only. Create an account first, then pick a plan on the question page.`,
      }[lock],
      login: `Sign in to open “${title}”.`,
    }),
    post: (title: string, lock: Lock): NextCopy => ({
      title: lock === "free" ? "Create a free account" : "Create an account to keep reading",
      lead: {
        free: `You then go back to “${title}”. Your account remembers what you have read and schedules interview questions for review.`,
        pro: `“${title}” is a Pro post. A free account can read a few Pro posts each day.`,
        proOnly: `“${title}” opens with Pro only. Create an account first, then pick a plan at the end of the preview.`,
        max: `“${title}” opens with Pro Max only. Create an account first, then pick a plan at the end of the preview.`,
      }[lock],
      login: `Sign in to go back to “${title}”.`,
    }),
    checkout: (plan: string, price: string | null, until: string | null): NextCopy => ({
      title: `Create an account to buy ${plan}`,
      lead: `${price ? `${plan}: ${price}${until ? `, deal price until ${until}` : ""}. ` : ""}You then go to checkout with this plan already selected.`,
      login: `Sign in to pay for ${plan}${price ? `, ${price}${until ? ` (deal price until ${until})` : ""}` : ""}.`,
    }),
  },
};

export function nextStrings(locale: Locale) {
  return strings[locale];
}
