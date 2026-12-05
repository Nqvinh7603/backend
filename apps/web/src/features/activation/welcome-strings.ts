import type { Locale } from "@/lib/i18n";
import type { Level } from "./welcome";

const strings = {
  vi: {
    meta: "Chào mừng",
    kicker: "Chào mừng bạn đến với SteelReed",
    question: "Bạn đang ôn cho level nào?",
    lead: "Chọn một level, mình gợi ý ba việc nhỏ để bắt đầu. Đổi lại lúc nào cũng được.",
    levels: {
      junior: { name: "Junior", body: "Dưới 2 năm, nắm chắc nền tảng Java, SQL, HTTP." },
      middle: { name: "Middle", body: "2–5 năm, hiểu bên trong framework, cache, message queue." },
      senior: { name: "Senior", body: "Thiết kế hệ thống, đánh đổi, sự cố thực tế." },
    } satisfies Record<Level, { name: string; body: string }>,
    startersTitle: (level: string) => `Ba việc đầu tiên cho ${level}`,
    startersLead: "Toàn bộ là nội dung miễn phí, mỗi việc vài phút.",
    open: "Mở",
    startFirst: "Bắt đầu với việc đầu tiên",
    change: "Đổi level",
    toHome: "Về trang Hôm nay",
    skip: "Bỏ qua",
  },
  en: {
    meta: "Welcome",
    kicker: "Welcome to SteelReed",
    question: "Which level are you preparing for?",
    lead: "Pick a level and we suggest three small things to start with. You can change it any time.",
    levels: {
      junior: { name: "Junior", body: "Under 2 years: solid Java, SQL and HTTP basics." },
      middle: { name: "Middle", body: "2–5 years: framework internals, caching, message queues." },
      senior: { name: "Senior", body: "System design, trade-offs, real incidents." },
    } satisfies Record<Level, { name: string; body: string }>,
    startersTitle: (level: string) => `Three first things for ${level}`,
    startersLead: "All free content, a few minutes each.",
    open: "Open",
    startFirst: "Start with the first one",
    change: "Change level",
    toHome: "Go to Today",
    skip: "Skip",
  },
} satisfies Record<Locale, unknown>;

export const welcomeStrings = (locale: Locale) => strings[locale];
