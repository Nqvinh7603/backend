import type { Locale } from "@/lib/i18n";

// Chữ của chương trình mời bạn bè: trang /me/invite, dải "Bạn được mời" ở trang đăng ký, dòng gợi ý ở /pro và /me/pro.
const TEXT = {
  vi: {
    title: "Mời bạn bè",
    lead: "Gửi link riêng của bạn cho bạn bè đang ôn phỏng vấn backend.",
    how: [
      "Bạn của bạn đăng ký qua link này và xác nhận email: cả hai được +7 ngày Pro, cộng nối vào hạn Pro hiện có.",
      "Mỗi tháng bạn nhận tối đa 30 ngày Pro từ lời mời. Tự mời chính mình không được tính.",
    ],
    linkLabel: "Link mời của bạn",
    copy: "Chép link",
    copied: "Đã chép",
    shareThreads: "Threads",
    shareFacebook: "Facebook",
    shareZalo: "Zalo",
    zaloCopied: "Đã chép link, dán vào Zalo nhé",
    shareMessage: "Mình đang ôn phỏng vấn backend trên SteelReed. Đăng ký qua link này để nhận 7 ngày Pro miễn phí:",
    stats: { joined: "Bạn đã tham gia", days: "Ngày Pro đã nhận", left: "Ngày thưởng còn lại tháng này" },
    pending: (count: number) => `${count} người đã đăng ký, đang chờ xác nhận email.`,
    error: "Chưa tải được link mời. Thử lại sau ít phút.",
    banner: "Bạn được mời: đăng ký để nhận 7 ngày Pro miễn phí.",
    proLine: "Hoặc mời bạn bè để nhận Pro miễn phí",
  },
  en: {
    title: "Invite friends",
    lead: "Send your personal link to friends preparing for backend interviews.",
    how: [
      "Your friend signs up through this link and confirms their email: you both get +7 days of Pro, added after any Pro you already have.",
      "You can earn up to 30 days of Pro from invites each month. Inviting yourself does not count.",
    ],
    linkLabel: "Your invite link",
    copy: "Copy link",
    copied: "Copied",
    shareThreads: "Threads",
    shareFacebook: "Facebook",
    shareZalo: "Zalo",
    zaloCopied: "Link copied, paste it into Zalo",
    shareMessage: "I'm preparing for backend interviews on SteelReed. Sign up through this link for 7 days of Pro free:",
    stats: { joined: "Friends joined", days: "Pro days earned", left: "Reward days left this month" },
    pending: (count: number) => `${count} signed up and still need to confirm their email.`,
    error: "Couldn't load your invite link. Try again in a few minutes.",
    banner: "You were invited: sign up to get 7 days of Pro free.",
    proLine: "Or invite friends to get Pro for free",
  },
} as const;

export function referralStrings(locale: Locale) {
  return TEXT[locale];
}

export const INVITE_PATH = "/me/invite/";
