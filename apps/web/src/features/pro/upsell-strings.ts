import type { Locale } from "@/lib/i18n";

// Chữ của bảng mời Pro lúc cần (hết lượt dùng thử, khách gặp câu Pro) và dòng "còn N lượt dùng thử".
const strings = {
  vi: {
    exhaustedTitle: (limit: number, what: string) => `Bạn đã dùng hết ${limit} lượt thử ${what} hôm nay`,
    what: { answers: "câu chuyên sâu", code: "chạy code Pro", mock: "phỏng vấn thử" },
    exhaustedBody: "Lượt mới mở lúc 0 giờ (giờ Việt Nam). Không muốn chờ? Mở Pro để dùng không giới hạn.",
    guestTitle: (perDay: number) => `Đăng ký miễn phí để dùng thử Pro ${perDay} lượt/ngày`,
    guestBody: "Tài khoản miễn phí đọc đủ mọi câu cơ bản, và mỗi ngày được mở thử vài câu chuyên sâu, chạy thử bài code Pro và 1 buổi phỏng vấn thử.",
    value: (answers: number | null) => [answers ? `Toàn bộ ${answers} đáp án, kể cả câu chuyên sâu` : "Toàn bộ đáp án, kể cả câu chuyên sâu", "Chạy code và nộp bài không giới hạn", "Phỏng vấn thử bấm giờ không giới hạn"],
    plansLabel: "Giá các gói",
    payQr: "Mở Pro bằng QR (tự mở sau ~1 phút)",
    payQrManual: "Mở Pro bằng QR",
    invite: "Mời bạn bè nhận 7 ngày Pro",
    signUp: "Đăng ký miễn phí",
    signIn: "Đã có tài khoản? Đăng nhập",
    remaining: (left: number) => `Còn ${left} lượt dùng thử Pro hôm nay`,
    trialNote: { answers: "Bạn đang đọc câu chuyên sâu bằng lượt dùng thử Pro.", code: "Bài Pro: lần chạy đầu tiên hôm nay tính 1 lượt, chạy lại bài này không tính thêm.", mock: "Thành viên miễn phí: 1 buổi phỏng vấn thử Pro mỗi ngày." },
    unlockedToday: "Bài này đã mở bằng lượt dùng thử hôm nay: chạy và nộp thoải mái.",
    upgrade: "Xem gói Pro",
  },
  en: {
    exhaustedTitle: (limit: number, what: string) => `You have used all ${limit} ${what} trials today`,
    what: { answers: "in-depth answer", code: "Pro code run", mock: "mock interview" },
    exhaustedBody: "New trials open at midnight (Vietnam time). Don't want to wait? Unlock Pro for unlimited use.",
    guestTitle: (perDay: number) => `Sign up free to try Pro ${perDay} times a day`,
    guestBody: "A free account reads every basic question in full, and each day can open a few in-depth answers, run Pro code exercises and take 1 mock interview.",
    value: (answers: number | null) => [answers ? `All ${answers} answers, in-depth ones included` : "All answers, in-depth ones included", "Unlimited code runs and submissions", "Unlimited timed mock interviews"],
    plansLabel: "Plan prices",
    payQr: "Unlock Pro by QR (opens in ~1 minute)",
    payQrManual: "Unlock Pro by QR",
    invite: "Invite a friend, get 7 days of Pro",
    signUp: "Sign up free",
    signIn: "Have an account? Sign in",
    remaining: (left: number) => `${left} Pro ${left === 1 ? "trial" : "trials"} left today`,
    trialNote: { answers: "You are reading an in-depth answer with a Pro trial.", code: "Pro exercise: the first run today uses 1 trial; running it again costs nothing.", mock: "Free members: 1 Pro mock interview a day." },
    unlockedToday: "This exercise is unlocked by today's trial: run and submit freely.",
    upgrade: "See Pro plans",
  },
};

export type UpsellStrings = (typeof strings)["vi"];

export function upsellStrings(locale: Locale): UpsellStrings {
  return strings[locale];
}
