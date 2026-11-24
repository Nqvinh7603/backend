import type { Locale } from "@/lib/i18n";

// Chữ của màn đăng nhập / đăng ký. Chỉ có Google: lần đăng nhập đầu tiên tự tạo tài khoản.
const strings = {
  vi: {
    login: { title: "Đăng nhập", lead: "Tiếp tục lộ trình, thẻ ôn và chuỗi ngày học của bạn trên mọi máy.", switchText: "Chưa có tài khoản?", switchLink: "Tạo tài khoản" },
    signup: { title: "Tạo tài khoản", lead: "Lần đầu đăng nhập bằng Google sẽ tạo tài khoản. Không cần mật khẩu riêng.", switchText: "Đã có tài khoản?", switchLink: "Đăng nhập" },
    google: "Tiếp tục với Google",
    locked: "Phần này dành cho thành viên. Đăng nhập miễn phí bằng Google để mở lộ trình, thẻ ôn, phỏng vấn thử và mô phỏng.",
    terms: "Site chỉ đọc tên, email và ảnh đại diện Google của bạn để lưu tiến độ học. Không đăng gì lên tài khoản của bạn.",
    errors: {
      failed: "Đăng nhập Google không thành công. Hãy thử lại.",
      disabled: "Tài khoản này đã bị khoá. Liên hệ quản trị viên nếu bạn nghĩ đây là nhầm lẫn.",
      invite_required: "Site đang chỉ nhận người được mời. Hãy xin quản trị viên một lời mời.",
      email_mismatch: "Email Google vừa dùng không khớp với lời mời. Hãy đăng nhập bằng đúng email được mời.",
      invite_invalid: "Lời mời đã hết hạn, bị thu hồi hoặc đã được dùng.",
    } as Record<string, string>,
    panel: {
      title: "Mỗi ngày một chút, đủ để vào vòng phỏng vấn senior",
      posts: "bài viết",
      stages: "chặng lộ trình",
      simulations: "mô phỏng hệ thống",
      quote: "Phần lớn bài ở đây bắt đầu từ một lỗi thật ở công việc: giao dịch trùng, callback mất, cache trả số cũ.",
    },
  },
  en: {
    login: { title: "Sign in", lead: "Pick up your roadmap, review cards and study streak on any device.", switchText: "No account yet?", switchLink: "Create one" },
    signup: { title: "Create an account", lead: "Your first Google sign-in creates the account. No separate password.", switchText: "Already have an account?", switchLink: "Sign in" },
    google: "Continue with Google",
    locked: "This part is for members. Sign in free with Google to unlock the roadmap, review cards, mock interviews and simulations.",
    terms: "We only read your Google name, email and avatar to save your progress. Nothing is posted to your account.",
    errors: {
      failed: "Google sign-in didn't complete. Try again.",
      disabled: "This account is disabled. Contact an admin if you think that's a mistake.",
      invite_required: "The site is invite-only right now. Ask an admin for an invite.",
      email_mismatch: "The Google email you used doesn't match the invite. Sign in with the invited email.",
      invite_invalid: "The invite has expired, was revoked or was already used.",
    } as Record<string, string>,
    panel: {
      title: "A little every day, enough for a senior interview loop",
      posts: "posts",
      stages: "roadmap stages",
      simulations: "system simulations",
      quote: "Most posts here started from a real bug at work: a duplicate transaction, a lost callback, a cache serving stale numbers.",
    },
  },
};

export function authStrings(locale: Locale) {
  return strings[locale];
}
