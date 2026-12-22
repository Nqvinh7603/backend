import type { Locale } from "@/lib/i18n";

// Chữ của phần email trong tài khoản: dòng báo trước (đăng ký, làm quen), công tắc ở /me và trang hủy nhận.
const strings = {
  vi: {
    optIn: "Nhận email khi có bài mới",
    optInHint: "Tối đa vài thư mỗi tháng. Hủy bất cứ lúc nào bằng một cú bấm trong thư.",
    notice: {
      on: "SteelReed gửi email nhắc ôn và ưu đãi. Tắt lúc nào cũng được.",
      turnOff: "Tắt email này",
      off: "Đã tắt. Bạn sẽ không nhận email nhắc ôn hay ưu đãi. Muốn bật lại thì vào trang Tiến độ.",
      failed: "Chưa tắt được, thử lại sau.",
      signup: "Có tài khoản, bạn sẽ nhận email nhắc ôn và ưu đãi từ SteelReed. Tắt lúc nào cũng được, trong thư hoặc ở trang Tiến độ.",
    },
    marketing: {
      setting: "Email nhắc ôn và ưu đãi",
      settingHint: "Nhắc khi có câu đến hạn, gợi ý học và ưu đãi Pro. Tối đa 1 email mỗi ngày, ưu đãi tối đa 2 email mỗi tháng, thêm thư khi ra mắt tính năng mới.",
      optedOut: "Bạn đã tắt. Email về tài khoản và thanh toán vẫn gửi.",
    },
    settings: {
      title: "Email",
      saved: "Đã lưu.",
      failed: "Chưa lưu được. Thử lại sau.",
    },
    unsubscribe: {
      title: "Tắt email nhắc ôn, bài mới và ưu đãi",
      working: "Đang tắt…",
      done: "Bạn sẽ không nhận email nhắc ôn, bài mới hay ưu đãi nữa.",
      doneBody: "Email về tài khoản và thanh toán vẫn gửi như thường.",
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
    notice: {
      on: "SteelReed emails study reminders and offers. Turn them off any time.",
      turnOff: "Turn off these emails",
      off: "Turned off. You will not get reminder or offer emails. You can turn them back on from the Progress page.",
      failed: "Could not turn them off. Try again later.",
      signup: "With an account you get study reminders and offers from SteelReed by email. Turn them off any time, in the email or on the Progress page.",
    },
    marketing: {
      setting: "Study reminders and offers",
      settingHint: "A reminder when questions are due, study suggestions and Pro offers. At most 1 email a day and 2 offers a month, plus a note when something new launches.",
      optedOut: "You turned these off. Account and payment emails still arrive.",
    },
    settings: {
      title: "Email",
      saved: "Saved.",
      failed: "Could not save. Try again later.",
    },
    unsubscribe: {
      title: "Turn off reminder, new-post and offer emails",
      working: "Unsubscribing…",
      done: "You will no longer get reminder, new-post or offer emails.",
      doneBody: "Account and payment emails still arrive as usual.",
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
