import type { Locale } from "@/lib/i18n";

// Chữ của phần email trong tài khoản: ô đăng ký bản tin (đăng ký, nhận lời mời, /me) và trang hủy nhận.
const strings = {
  vi: {
    optIn: "Nhận email khi có bài mới",
    optInHint: "Tối đa vài thư mỗi tháng. Hủy bất cứ lúc nào bằng một cú bấm trong thư.",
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
