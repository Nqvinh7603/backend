import type { Locale } from "@/lib/i18n";

// Chữ của bản xem trước cho khách (Mô phỏng, Luyện code, Luyện SQL, MiniWallet).
const strings = {
  vi: {
    signup: "Đăng ký miễn phí",
    login: "Đăng nhập",
    flow: {
      ctaTitle: "Đăng ký miễn phí để xem hết mô phỏng",
      ctaBody: (rest: number) => `Còn ${rest} bước nữa. Tạo tài khoản để chạy từng bước trên sơ đồ, tự phát cả luồng và xem nhật ký request.`,
      teaches: "Luồng này dạy gì",
      diagram: "Sơ đồ",
      firstSteps: (shown: number, total: number) => `${shown} bước đầu (trên ${total})`,
      local: "xử lý tại chỗ",
      posts: "Bài viết liên quan",
      questions: "Câu hỏi phỏng vấn liên quan",
      description: (summary: string) => `Mô phỏng từng bước: ${summary}`,
    },
    code: {
      ctaTitle: "Đăng ký miễn phí để chạy code",
      ctaBody: "Tạo tài khoản để chạy ví dụ, nộp bài với test ẩn, mở gợi ý từng bước và xem lời giải sau khi làm.",
      ctaBodyPro: "Bài Pro. Tạo tài khoản miễn phí để xem code mẫu, chạy thử với lượt dùng thử Pro, mở gợi ý và lời giải.",
      starter: "Code mẫu",
      starterFix: "Code AI viết (có lỗi)",
      starterPro: "Code mẫu của bài Pro hiện sau khi đăng nhập.",
      proOnly: "Bài chỉ dành cho Pro: đề đầy đủ và code mẫu mở với gói Pro.",
      ctaBodyProOnly: "Một trong những bài khó nhất, chỉ dành cho Pro (không có lượt dùng thử). Tạo tài khoản miễn phí để bắt đầu từ các bài miễn phí.",
      description: (title: string, statement: string) => `Bài tập Java: ${title}. ${statement}`,
    },
    sql: {
      ctaTitle: "Đăng ký miễn phí để chạy SQL",
      ctaBody: "Tạo tài khoản để chạy truy vấn trên PostgreSQL ngay trong trình duyệt, chấm kết quả, mở gợi ý và xem lời giải.",
      tables: "Bảng dữ liệu",
      starter: "SQL ban đầu",
      starterPro: "SQL ban đầu của bài Pro hiện sau khi đăng nhập.",
      proOnly: "Bài chỉ dành cho Pro: đề đầy đủ, bảng dữ liệu và SQL ban đầu mở với gói Pro.",
      ctaBodyProOnly: "Một trong những bài SQL khó nhất, chỉ dành cho Pro (không có lượt dùng thử). Tạo tài khoản miễn phí để bắt đầu từ các bài miễn phí.",
      description: (title: string, prompt: string) => `Bài tập SQL: ${title}. ${prompt}`,
    },
    lab: {
      ctaTitle: "Đăng ký miễn phí để làm bài này",
      ctaBody: (steps: number) => `${steps} bước để tick, kết quả phải thấy, cách thử phá và câu hỏi agent hỏi lại dành cho thành viên.`,
      ctaBodyPro: (steps: number) => `Bài Pro: ${steps} bước để tick, kết quả phải thấy, cách thử phá và câu hỏi agent hỏi lại. Tạo tài khoản miễn phí để làm bằng lượt dùng thử Pro.`,
      ctaBodyProOnly: (steps: number) => `Bài chỉ dành cho Pro (không có lượt dùng thử): nhiệm vụ và ${steps} bước mở với gói Pro.`,
      task: "Nhiệm vụ",
      readPost: "Đọc bài gốc",
      description: (title: string) => `Bài tập dự án MiniWallet: ${title}. Tự tay làm theo từng bước, có kết quả phải thấy và cách thử phá.`,
    },
  },
  en: {
    signup: "Sign up free",
    login: "Log in",
    flow: {
      ctaTitle: "Sign up free to see the whole simulation",
      ctaBody: (rest: number) => `${rest} more ${rest === 1 ? "step" : "steps"}. Create an account to play each step on the diagram, auto-play the flow and see the request log.`,
      teaches: "What this flow teaches",
      diagram: "Diagram",
      firstSteps: (shown: number, total: number) => `First ${shown} steps (of ${total})`,
      local: "handled locally",
      posts: "Related posts",
      questions: "Related interview questions",
      description: (summary: string) => `Step-by-step simulation: ${summary}`,
    },
    code: {
      ctaTitle: "Sign up free to run code",
      ctaBody: "Create an account to run the examples, submit against hidden tests, open hints one at a time and see the solution afterwards.",
      ctaBodyPro: "Pro exercise. Create a free account to see the starter code, run it with a Pro trial, open hints and the solution.",
      starter: "Starter code",
      starterFix: "The AI's code (with a bug)",
      starterPro: "The starter code of a Pro exercise shows after you log in.",
      proOnly: "Pro only: the full task and the starter code open with Pro.",
      ctaBodyProOnly: "One of the hardest exercises, Pro only (no trial). Create a free account to start with the free ones.",
      description: (title: string, statement: string) => `Java exercise: ${title}. ${statement}`,
    },
    sql: {
      ctaTitle: "Sign up free to run SQL",
      ctaBody: "Create an account to run queries on PostgreSQL in your browser, check the result, open hints and see the solution.",
      tables: "Tables",
      starter: "Starting SQL",
      starterPro: "The starting SQL of a Pro exercise shows after you log in.",
      proOnly: "Pro only: the full task, the tables and the starting SQL open with Pro.",
      ctaBodyProOnly: "One of the hardest SQL exercises, Pro only (no trial). Create a free account to start with the free ones.",
      description: (title: string, prompt: string) => `SQL exercise: ${title}. ${prompt}`,
    },
    lab: {
      ctaTitle: "Sign up free to do this lab",
      ctaBody: (steps: number) => `${steps} steps to tick, what you should see, how to break it and the agent's follow-up questions are for members.`,
      ctaBodyPro: (steps: number) => `Pro lab: ${steps} steps to tick, what you should see, how to break it and the agent's follow-up questions. Create a free account to do it with a Pro trial.`,
      ctaBodyProOnly: (steps: number) => `Pro only (no trial): the task and ${steps} steps open with Pro.`,
      task: "Task",
      readPost: "Read the source post",
      description: (title: string) => `MiniWallet project lab: ${title}. Build it step by step, with the output you should see and ways to break it.`,
    },
  },
};

export type PreviewStrings = (typeof strings)["vi"];

export function previewStrings(locale: Locale): PreviewStrings {
  return strings[locale];
}
