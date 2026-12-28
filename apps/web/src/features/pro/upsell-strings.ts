import type { Locale } from "@/lib/i18n";

// Chữ của bảng mời Pro lúc cần (hết lượt dùng thử, khách gặp câu Pro) và dòng "còn N lượt dùng thử".
const strings = {
  vi: {
    exhaustedTitle: (limit: number, what: string) => `Bạn đã dùng hết ${limit} lượt thử ${what} hôm nay`,
    what: { answers: "câu chuyên sâu", code: "chạy code Pro", mock: "phỏng vấn thử", posts: "đọc bài Pro" },
    exhaustedBody: "Lượt mới mở lúc 0 giờ (giờ Việt Nam). Không muốn chờ? Pro không tính lượt thử: 60 đáp án Pro và 200 lượt chạy code mỗi ngày.",
    guestTitle: (perDay: number) => `Đăng ký miễn phí để dùng thử Pro ${perDay} lượt/ngày`,
    guestBody: "Tài khoản miễn phí đọc đủ đáp án các câu miễn phí, và mỗi ngày được mở thử vài câu chuyên sâu, chạy thử bài code Pro và 1 buổi phỏng vấn thử.",
    value: (answers: number | null) => [answers ? `${answers} đáp án, kể cả câu chuyên sâu` : "Đáp án câu chuyên sâu", "Chạy code và nộp bài, 200 lượt mỗi ngày", "Phỏng vấn thử bấm giờ, không tính lượt thử"],
    plansLabel: "Giá các gói",
    payQr: "Mở Pro bằng QR (tự mở sau ~1 phút)",
    payQrManual: "Mở Pro bằng QR",
    invite: "Mời bạn bè nhận 7 ngày Pro",
    signUp: "Đăng ký miễn phí",
    signIn: "Đã có tài khoản? Đăng nhập",
    quietPro: "Đáp án câu này dành cho thành viên Pro. Bấm sang câu tiếp theo để học tiếp.",
    seePlans: "Xem gói Pro",
    // Khách gặp chỗ khoá còn mở được bằng lượt thử (07/12/2026): nút chính là đăng ký, xong quay lại đúng chỗ và tự mở.
    guestTry: {
      answers: { title: "Xem đáp án này miễn phí", cta: "Đăng ký miễn phí để xem đáp án", body: (n: number) => `Tài khoản miễn phí mở được ${n} câu chuyên sâu mỗi ngày. Đăng ký xong bạn quay lại đúng câu này và đáp án tự mở bằng 1 lượt.` },
      posts: { title: "Đọc trọn bài này miễn phí", cta: "Đăng ký miễn phí để đọc tiếp", body: (n: number) => `Tài khoản miễn phí đọc trọn được ${n} bài Pro mỗi ngày. Đăng ký xong bạn quay lại đúng bài này và bài tự mở bằng 1 lượt.` },
      code: { title: "Chạy thử bài này miễn phí", cta: "Đăng ký miễn phí để chạy code", body: (n: number) => `Tài khoản miễn phí chạy và nộp được ${n} bài code Pro mỗi ngày. Đăng ký xong bạn quay lại đúng bài này.` },
      mock: { title: "Phỏng vấn thử miễn phí", cta: "Đăng ký miễn phí để phỏng vấn thử", body: (n: number) => `Tài khoản miễn phí có ${n} buổi phỏng vấn thử bấm giờ mỗi ngày. Đăng ký xong bạn quay lại đúng trang này.` },
    },
    remaining: (left: number) => `Còn ${left} lượt dùng thử Pro hôm nay`,
    trialNote: { answers: "Bạn đang đọc câu chuyên sâu bằng lượt dùng thử Pro.", code: "Bài Pro: lần chạy đầu tiên hôm nay tính 1 lượt, chạy lại bài này không tính thêm.", mock: "Thành viên miễn phí: 1 buổi phỏng vấn thử Pro mỗi ngày.", posts: "Bạn đang đọc bài Pro bằng lượt đọc thử." },
    unlockedToday: "Bài này đã mở bằng lượt dùng thử hôm nay. Chạy và nộp lại không tính thêm lượt.",
    upgrade: "Xem gói Pro",
    // Bài học Pro của Lộ trình.
    lesson: {
      title: "Học tiếp bài này với Pro",
      body: (minutes: number) => `Còn khoảng ${minutes} phút học: phần giải thích còn lại, code mẫu và bài tập của bài.`,
      value: (lessons: number) => `Học đủ ${lessons} bài của lộ trình từ số 0 và đọc mọi bài viết`,
      guestTry: { title: "Đọc trọn bài này miễn phí", cta: "Đăng ký miễn phí để học tiếp", body: (n: number) => `Tài khoản miễn phí mở được ${n} bài Pro mỗi ngày, tính cả bài học và bài viết. Đăng ký xong bạn quay lại đúng bài này và bài tự mở bằng 1 lượt.` },
    },
    post: {
      title: "Đọc tiếp với Pro",
      body: (minutes: number) => `Còn khoảng ${minutes} phút đọc: phần đi sâu, ví dụ đầy đủ và những chỗ hay sai khi làm thật.`,
      proOnlyTitle: "Bài chuyên sâu chỉ dành cho Pro",
      proOnlyBody: "Bài thuộc nhóm chuyên sâu nhất: không mở bằng lượt đọc thử, chỉ tài khoản Pro đọc được toàn bài.",
      guestTitle: (perDay: number) => `Đăng ký miễn phí để đọc thử ${perDay} bài/ngày`,
      guestBody: "Tài khoản miễn phí đọc đủ các bài miễn phí, và mỗi ngày được đọc trọn vài bài Pro.",
      outline: "Phần còn lại của bài",
      readWithTrial: "Đọc toàn bài bằng 1 lượt thử",
      trialLeft: (left: number, limit: number) => `Còn ${left}/${limit} lượt đọc thử hôm nay`,
      value: (answers: number | null) => ["Đọc trọn mọi bài, kể cả bài chuyên sâu", answers ? `${answers} đáp án phỏng vấn` : "Đáp án phỏng vấn chuyên sâu", "Phỏng vấn thử, chạy code 200 lượt mỗi ngày"],
    },
  },
  en: {
    exhaustedTitle: (limit: number, what: string) => `You have used all ${limit} ${what} trials today`,
    what: { answers: "in-depth answer", code: "Pro code run", mock: "mock interview", posts: "Pro post read" },
    exhaustedBody: "New trials open at midnight (Vietnam time). Don't want to wait? Pro has no trial count: 60 Pro answers and 200 code runs a day.",
    guestTitle: (perDay: number) => `Sign up free to try Pro ${perDay} times a day`,
    guestBody: "A free account reads the free questions in full, and each day can open a few in-depth answers, run Pro code exercises and take 1 mock interview.",
    value: (answers: number | null) => [answers ? `${answers} answers, in-depth ones included` : "In-depth answers", "Run and submit code, 200 runs a day", "Timed mock interviews, no trial count"],
    plansLabel: "Plan prices",
    payQr: "Unlock Pro by QR (opens in ~1 minute)",
    payQrManual: "Unlock Pro by QR",
    invite: "Invite a friend, get 7 days of Pro",
    signUp: "Sign up free",
    signIn: "Have an account? Sign in",
    quietPro: "This answer is for Pro members. Move on to the next card to keep going.",
    seePlans: "See Pro plans",
    guestTry: {
      answers: { title: "See this answer for free", cta: "Sign up free to see the answer", body: (n: number) => `A free account opens ${n} in-depth ${n === 1 ? "question" : "questions"} a day. Once signed up you come back to this question and the answer opens with 1 trial.` },
      posts: { title: "Read this whole post for free", cta: "Sign up free to keep reading", body: (n: number) => `A free account reads ${n} Pro ${n === 1 ? "post" : "posts"} in full each day. Once signed up you come back to this post and it opens with 1 trial.` },
      code: { title: "Run this exercise for free", cta: "Sign up free to run the code", body: (n: number) => `A free account runs and submits ${n} Pro code ${n === 1 ? "exercise" : "exercises"} a day. Once signed up you come back to this exercise.` },
      mock: { title: "Take a mock interview for free", cta: "Sign up free to take the interview", body: (n: number) => `A free account gets ${n} timed mock ${n === 1 ? "interview" : "interviews"} a day. Once signed up you come back to this page.` },
    },
    remaining: (left: number) => `${left} Pro ${left === 1 ? "trial" : "trials"} left today`,
    trialNote: { answers: "You are reading an in-depth answer with a Pro trial.", code: "Pro exercise: the first run today uses 1 trial; running it again costs nothing.", mock: "Free members: 1 Pro mock interview a day.", posts: "You are reading a Pro post with a trial read." },
    unlockedToday: "This exercise is unlocked by today's trial. Running and submitting it again uses no extra trial.",
    upgrade: "See Pro plans",
    lesson: {
      title: "Finish this lesson with Pro",
      body: (minutes: number) => `About ${minutes} more minutes: the rest of the explanation, the sample code and the exercise.`,
      value: (lessons: number) => `All ${lessons} lessons of the roadmap, and every post`,
      guestTry: { title: "Read this whole lesson for free", cta: "Sign up free to keep learning", body: (n: number) => `A free account opens ${n} Pro ${n === 1 ? "read" : "reads"} a day, lessons and posts together. Once signed up you come back to this lesson and it opens with 1 trial.` },
    },
    post: {
      title: "Keep reading with Pro",
      body: (minutes: number) => `About ${minutes} more minutes of reading: the deep dive, full examples and the mistakes people make in real projects.`,
      proOnlyTitle: "This in-depth post is for Pro",
      proOnlyBody: "One of the deepest posts on the site: trial reads don't open it, only Pro accounts read it in full.",
      guestTitle: (perDay: number) => `Sign up free to read ${perDay} Pro posts a day`,
      guestBody: "A free account reads the free posts in full, and each day can read a few Pro posts end to end.",
      outline: "Rest of this post",
      readWithTrial: "Read the full post with 1 trial",
      trialLeft: (left: number, limit: number) => `${left}/${limit} trial reads left today`,
      value: (answers: number | null) => ["Every post in full, in-depth ones included", answers ? `${answers} interview answers` : "In-depth interview answers", "Mock interviews, 200 code runs a day"],
    },
  },
};

export type UpsellStrings = (typeof strings)["vi"];

export function upsellStrings(locale: Locale): UpsellStrings {
  return strings[locale];
}
