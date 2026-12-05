import type { Locale } from "@/lib/i18n";

// Chữ của phần email trong tài khoản: ô đăng ký bản tin (đăng ký, nhận lời mời, /me) và trang hủy nhận.
const strings = {
  vi: {
    optIn: "Nhận email khi có bài mới",
    optInHint: "Tối đa vài thư mỗi tháng. Hủy bất cứ lúc nào bằng một cú bấm trong thư.",
    marketing: {
      optIn: "Nhận voucher, ưu đãi Pro và bài mới qua email",
      optInHint: "Tối đa 2 email ưu đãi mỗi tháng. Huỷ bất cứ lúc nào bằng một cú bấm trong thư.",
      setting: "Email ưu đãi",
      settingHint: "Voucher và ưu đãi Pro, tối đa 2 email mỗi tháng.",
      since: (date: string, source: string) => `Đồng ý từ ${date} (${source}).`,
      optedOut: "Bạn đã tắt email ưu đãi.",
      sources: { signup: "khi đăng ký", prompt: "qua lời mời trên trang", checkout: "ở trang thanh toán", paywall: "dưới khung khoá Pro", settings: "trong cài đặt" },
      offer: {
        text: "Chưa cần Pro lúc này? Nhận email khi có mã giảm giá Pro.",
        hint: "Tối đa 2 email/tháng, huỷ bằng một cú bấm trong thư.",
        accept: "Nhận mã giảm giá",
        accepted: "Đã bật. Mã giảm giá mới sẽ gửi tới email của bạn.",
      },
      prompt: {
        title: "Nhận voucher và ưu đãi Pro qua email?",
        body: "Tối đa 2 email/tháng, huỷ bất cứ lúc nào.",
        accept: "Nhận ưu đãi",
        decline: "Không, cảm ơn",
        close: "Để sau",
        accepted: "Đã bật email ưu đãi. Tắt lúc nào cũng được ở trang Tiến độ.",
        declined: "Đã ghi nhận, bạn sẽ không nhận email ưu đãi.",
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
      optIn: "Get vouchers, Pro offers and new posts by email",
      optInHint: "At most 2 offer emails a month. Unsubscribe any time with one click in the email.",
      setting: "Offer emails",
      settingHint: "Vouchers and Pro offers, at most 2 emails a month.",
      since: (date: string, source: string) => `Agreed on ${date} (${source}).`,
      optedOut: "You turned offer emails off.",
      sources: { signup: "at sign-up", prompt: "from the on-site prompt", checkout: "on the checkout page", paywall: "under a Pro lock", settings: "in settings" },
      offer: {
        text: "Not ready for Pro yet? Get an email when there is a Pro discount code.",
        hint: "At most 2 emails a month, unsubscribe with one click.",
        accept: "Get discount codes",
        accepted: "Done. New discount codes will go to your inbox.",
      },
      prompt: {
        title: "Get vouchers and Pro offers by email?",
        body: "At most 2 emails a month, unsubscribe anytime.",
        accept: "Get offers",
        decline: "No, thanks",
        close: "Later",
        accepted: "Offer emails are on. Turn them off any time on the Progress page.",
        declined: "Got it, you will not get offer emails.",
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
