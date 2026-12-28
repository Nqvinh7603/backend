import type { Locale } from "@/lib/i18n";

// Chữ của chương trình mời bạn bè: trang /me/invite, dải "Bạn được mời" ở trang đăng ký, dòng gợi ý ở /pro và /me/pro.
const TEXT = {
  vi: {
    title: "Mời bạn bè",
    lead: "Gửi link riêng của bạn cho bạn bè đang học hoặc ôn phỏng vấn backend.",
    how: [
      "Bạn của bạn đăng ký qua link này, rồi trong 14 ngày đầu học 5 mục khác nhau trên site trong 2 ngày khác nhau (đọc câu hỏi phỏng vấn, mở đáp án Pro, chạy code bài tập, đọc bài Pro, làm thử thách hằng ngày): bạn ấy được 7 ngày Pro. Tiến độ chỉ lưu trong trình duyệt không được tính.",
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
    shareMessage: "Mình đang học Java backend trên SteelReed. Đăng ký qua link này, học 5 câu trong 2 ngày là được 7 ngày Pro miễn phí:",
    stats: { joined: "Bạn đã nhận thưởng", days: "Ngày Pro đã nhận", left: "Ngày thưởng còn lại" },
    pending: (count: number) => `${count} người đã đăng ký, đang chờ học đủ 5 mục.`,
    error: "Chưa tải được link mời. Thử lại sau ít phút.",
    banner: "Bạn được mời: đăng ký, rồi mở đáp án, chạy code hay làm thử thách đủ 5 mục trong 2 ngày khác nhau để nhận 7 ngày Pro miễn phí.",
    proLine: "Hoặc mời bạn bè để nhận Pro miễn phí",
  },
  en: {
    title: "Invite friends",
    lead: "Send your personal link to friends who are learning backend or preparing for interviews.",
    how: [
      "Your friend signs up through this link, then within their first 14 days studies 5 different items on the site on 2 different days (reading interview questions, opening Pro answers, running exercise code, reading Pro posts, doing the daily challenge): they get 7 days of Pro. Progress kept only in the browser does not count.",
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
    pending: (count: number) => `${count} signed up and still need to study 5 items.`,
    error: "Couldn't load your invite link. Try again in a few minutes.",
    banner: "You were invited: sign up, then open answers, run code or do the daily challenge for 5 items on 2 different days to get 7 days of Pro free.",
    proLine: "Or invite friends to get Pro for free",
  },
} as const;

export function referralStrings(locale: Locale) {
  return TEXT[locale];
}

export const INVITE_PATH = "/me/invite/";
