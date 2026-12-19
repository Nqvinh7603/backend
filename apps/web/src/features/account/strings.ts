import type { Locale } from "@/lib/i18n";

// Chữ của phần email trong tài khoản: ô đăng ký bản tin (đăng ký, nhận lời mời, /me) và trang hủy nhận.
const strings = {
  vi: {
    optIn: "Nhận email khi có bài mới",
    optInHint: "Tối đa vài thư mỗi tháng. Hủy bất cứ lúc nào bằng một cú bấm trong thư.",
    marketing: {
      optIn: "Nhắc tôi lịch ôn và gửi ưu đãi qua email",
      optInHint: "Nhắc ôn tối đa 1 email/ngày khi có câu đến hạn, ưu đãi tối đa 2 email/tháng. Huỷ bằng một cú bấm trong thư.",
      setting: "Email ưu đãi",
      settingHint: "Voucher và ưu đãi Pro tối đa 2 email mỗi tháng, cộng thư báo khi ra mắt tính năng mới.",
      since: (date: string, source: string) => `Đồng ý từ ${date} (${source}).`,
      optedOut: "Bạn đã tắt email ưu đãi.",
      sources: { signup: "khi đăng ký", signup_reminder: "khi đăng ký", prompt: "qua lời mời trên trang", checkout: "ở trang thanh toán", paywall: "dưới khung khoá Pro", settings: "trong cài đặt", level_test: "sau bài kiểm tra trình độ", ai_grade: "sau phỏng vấn AI", otto: "trong khung Otto", daily: "qua dải mời trên trang" },
      weekly: {
        title: "1 câu phỏng vấn mỗi tuần",
        body: "Nhận 1 câu phỏng vấn mới mỗi tuần và mã giảm giá khi có (tối đa 2 mail/tháng), thêm thư báo khi ra mắt tính năng mới. Huỷ bằng một cú bấm.",
        short: "Nhận 1 câu phỏng vấn mới mỗi tuần qua email, tối đa 2 mail/tháng.",
        accept: "Đồng ý",
        later: "Để sau",
        accepted: "Đã đăng ký. Mỗi email đều có link huỷ một cú bấm.",
        failed: "Chưa lưu được. Thử lại sau.",
        region: "Lời mời nhận email",
      },
      offer: {
        text: "Chưa cần Pro lúc này? Nhận email khi có mã giảm giá Pro.",
        hint: "Ưu đãi tối đa 2 email/tháng, thêm thư khi ra mắt tính năng mới. Huỷ bằng một cú bấm trong thư.",
        accept: "Nhận mã giảm giá",
        accepted: "Đã bật. Mã giảm giá mới sẽ gửi tới email của bạn.",
      },
      prompt: {
        title: "Bật nhắc lịch ôn qua email?",
        body: "Tối nào có câu đến hạn, bạn nhận 1 email nhắc, kèm ưu đãi Pro tối đa 2 email/tháng. Huỷ bằng một cú bấm.",
        accept: "Bật",
        decline: "Không",
        accepted: "Đã bật nhắc lịch ôn. Tắt lúc nào cũng được ở trang Tiến độ.",
        failed: "Chưa lưu được. Thử lại sau.",
      },
    },
    settings: {
      title: "Email",
      saved: "Đã lưu.",
      failed: "Chưa lưu được. Thử lại sau.",
    },
    unsubscribe: {
      title: "Hủy nhận email bài mới và nhắc học",
      working: "Đang hủy đăng ký…",
      done: "Bạn sẽ không nhận email bài mới hay email nhắc học nữa.",
      doneBody: "Email về tài khoản (xác nhận, đặt lại mật khẩu) vẫn gửi như thường.",
      undo: "Bấm nhầm? Đăng ký lại",
      resubscribed: "Đã đăng ký lại. Bạn sẽ nhận email khi có bài mới.",
      invalid: "Liên kết hủy đăng ký không hợp lệ",
      invalidBody: "Liên kết có thể đã bị cắt khi chép. Đăng nhập rồi tắt ở trang tài khoản.",
      failed: "Chưa kết nối được máy chủ. Thử tải lại trang.",
      toAccount: "Mở cài đặt tài khoản",
      toHome: "Về trang chủ",
    },
  },
  en: {
    optIn: "Email me about new posts",
    optInHint: "A few emails a month at most. Unsubscribe any time with one click in the email.",
    marketing: {
      optIn: "Email me review reminders and offers",
      optInHint: "At most 1 reminder a day when something is due, at most 2 offer emails a month. Unsubscribe with one click in the email.",
      setting: "Offer emails",
      settingHint: "Vouchers and Pro offers at most 2 emails a month, plus a note when something new launches.",
      since: (date: string, source: string) => `Agreed on ${date} (${source}).`,
      optedOut: "You turned offer emails off.",
      sources: { signup: "at sign-up", signup_reminder: "at sign-up", prompt: "from the on-site prompt", checkout: "on the checkout page", paywall: "under a Pro lock", settings: "in settings", level_test: "after the level test", ai_grade: "after an AI interview", otto: "in the Otto panel", daily: "from the on-site bar" },
      weekly: {
        title: "1 interview question a week",
        body: "Get 1 new interview question a week, plus discount codes when there are any (at most 2 emails a month) and a note when something new launches. Unsubscribe with one click.",
        short: "Get 1 new interview question a week by email, at most 2 emails a month.",
        accept: "Agree",
        later: "Later",
        accepted: "You are on the list. Every email has a one-click unsubscribe link.",
        failed: "Could not save. Try again later.",
        region: "Email invitation",
      },
      offer: {
        text: "Not ready for Pro yet? Get an email when there is a Pro discount code.",
        hint: "Offers at most 2 emails a month, plus a note when something new launches. Unsubscribe with one click.",
        accept: "Get discount codes",
        accepted: "Done. New discount codes will go to your inbox.",
      },
      prompt: {
        title: "Turn on review reminders by email?",
        body: "One email on evenings when questions are due, plus at most 2 Pro offer emails a month. Unsubscribe with one click.",
        accept: "Turn on",
        decline: "No",
        accepted: "Review reminders are on. Turn them off any time on the Progress page.",
        failed: "Could not save. Try again later.",
      },
    },
    settings: {
      title: "Email",
      saved: "Saved.",
      failed: "Could not save. Try again later.",
    },
    unsubscribe: {
      title: "Stop new-post and reminder emails",
      working: "Unsubscribing…",
      done: "You will no longer get new-post or reminder emails.",
      doneBody: "Account emails (confirmation, password reset) still arrive as usual.",
      undo: "Clicked by mistake? Subscribe again",
      resubscribed: "Subscribed again. You will get an email when a new post is out.",
      invalid: "This unsubscribe link is not valid",
      invalidBody: "It may have been cut off when copied. Sign in and turn it off on your account page.",
      failed: "Could not reach the server. Try reloading the page.",
      toAccount: "Open account settings",
      toHome: "Back to home",
    },
  },
};

export function accountStrings(locale: Locale) {
  return strings[locale];
}
