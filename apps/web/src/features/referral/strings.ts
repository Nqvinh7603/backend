import type { Locale } from "@/lib/i18n";

// Chữ của chương trình mời bạn bè: trang /me/invite, dải "Bạn được mời" ở trang đăng ký, dòng gợi ý ở /pro và /me/pro.
const TEXT = {
  vi: {
    title: "Mời bạn bè",
    lead: "Gửi link riêng của bạn cho bạn bè đang ôn phỏng vấn backend.",
    how: [
      "Bạn của bạn đăng ký qua link này, rồi học 5 câu hỏi phỏng vấn trong 2 ngày khác nhau (trong 14 ngày đầu): bạn ấy được 7 ngày Pro.",
      "Mỗi người bạn như vậy cho bạn thêm 7 ngày Pro, tối đa 60 ngày. Pro cộng nối vào hạn hiện có.",
      "Bạn cần có tài khoản từ 3 ngày và đã học 5 câu. Tự mời chính mình không được tính.",
    ],
    linkLabel: "Link mời của bạn",
    copy: "Chép link",
    copied: "Đã chép",
    shareThreads: "Threads",
    shareFacebook: "Facebook",
    shareZalo: "Zalo",
    zaloCopied: "Đã chép link, dán vào Zalo nhé",
    shareMessage: "Mình đang ôn phỏng vấn backend trên SteelReed. Đăng ký qua link này, học 5 câu trong 2 ngày là được 7 ngày Pro miễn phí:",
    stats: { joined: "Bạn đã nhận thưởng", days: "Ngày Pro đã nhận", left: "Ngày thưởng còn lại" },
    pending: (count: number) => `${count} người đã đăng ký, đang chờ học đủ 5 câu.`,
    error: "Chưa tải được link mời. Thử lại sau ít phút.",
    banner: "Bạn được mời: đăng ký và học 5 câu hỏi trong 2 ngày khác nhau để nhận 7 ngày Pro miễn phí.",
    proLine: "Hoặc mời bạn bè để nhận Pro miễn phí",
  },
  en: {
    title: "Invite friends",
    lead: "Send your personal link to friends preparing for backend interviews.",
    how: [
      "Your friend signs up through this link, then studies 5 interview questions on 2 different days (within their first 14 days): they get 7 days of Pro.",
      "Each such friend gives you 7 days of Pro, up to 60 days in total. Pro is added after any Pro you already have.",
      "Your account must be at least 3 days old with 5 questions studied. Inviting yourself does not count.",
    ],
    linkLabel: "Your invite link",
    copy: "Copy link",
    copied: "Copied",
    shareThreads: "Threads",
    shareFacebook: "Facebook",
    shareZalo: "Zalo",
    zaloCopied: "Link copied, paste it into Zalo",
    shareMessage: "I'm preparing for backend interviews on SteelReed. Sign up through this link and study 5 questions over 2 days for 7 days of Pro free:",
    stats: { joined: "Friends rewarded", days: "Pro days earned", left: "Reward days left" },
    pending: (count: number) => `${count} signed up and still need to study 5 questions.`,
    error: "Couldn't load your invite link. Try again in a few minutes.",
    banner: "You were invited: sign up and study 5 questions on 2 different days to get 7 days of Pro free.",
    proLine: "Or invite friends to get Pro for free",
  },
} as const;

export function referralStrings(locale: Locale) {
  return TEXT[locale];
}

export const INVITE_PATH = "/me/invite/";
