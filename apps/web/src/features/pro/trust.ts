import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { formatThousands, type ProPlan, type SiteProof } from "./types";

// Niềm tin ở /pro và trang thanh toán (13/12/2026: 7 ngày, 53 người mở thanh toán, 47 thấy QR, 43 bỏ đi). Không hứa hoàn tiền
// vô điều kiện, không hứa thời gian trả lời (chủ dự án); chỉ dùng số thật từ API; không lời chứng thực bịa.

export const WEEK_PLAN = "PRO_7D";

// Lý do rời trang sau khi thấy QR (một chạm, sự kiện checkout_exit_reason, chi tiết là khoá).
export const EXIT_REASONS = ["expensive", "not_now", "no_trust", "payment_error", "other"] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

const strings = {
  vi: {
    proof: {
      members: (n: string) => `${n} thành viên`,
      gradedThisWeek: (n: string) => `${n} câu trả lời được AI chấm tuần này`,
      passedThisWeek: (n: string) => `${n} bài tập và lab đã qua tuần này`,
      paidMembers: (n: string) => `${n} người đã mua Pro`,
    },
    weekTry: "Thử trước",
    weekTryLine: (price: string) => `Thử 7 ngày trước, thích thì nâng cấp: mua gói dài hơn trong 7 ngày, ${price} đã trả được trừ vào đơn mới.`,
    weekCredited: (amount: string) => `Đã trừ ${amount} từ gói 7 ngày`,
    facts: {
      title: "Thanh toán thế nào",
      bank: "Chuyển khoản VietQR qua ngân hàng, không nhập thẻ trên web.",
      auto: "Pro tự mở sau khoảng 10 giây khi tiền về.",
      manual: "Pro mở khi xác nhận đã nhận tiền.",
      mail: "Email xác nhận gửi ngay khi Pro mở.",
      problem: "Lỗi thanh toán?",
      report: "Báo lỗi",
      or: "hoặc email",
    },
    faqTitle: "Câu hỏi thường gặp",
    faq: (email: string) => [
      { q: "Có tự gia hạn không?", a: "Không. Trả một lần cho cả kỳ, không lưu thẻ, không trừ tiền định kỳ." },
      { q: "Hết hạn thì sao?", a: "Tài khoản về gói miễn phí, tiến độ và mục đã lưu giữ nguyên. Muốn dùng tiếp thì mua gói mới." },
      { q: "Đang có Pro mà mua Max thì sao?", a: "Phần Pro còn lại tạm dừng, Max hết thì chạy tiếp đủ số ngày. Không mất ngày Pro nào." },
      { q: "Có hoàn tiền không?", a: `Thanh toán là cuối cùng, site không cam kết hoàn tiền. Chuyển trùng hay chuyển nhầm: email ${email} kèm mã đơn trong 7 ngày, mỗi trường hợp được xem xét riêng.` },
      { q: "Thanh toán xong chưa thấy Pro thì làm gì?", a: `Tải lại trang này. Vẫn chưa có thì bấm Báo lỗi hoặc email ${email} kèm nội dung chuyển khoản.` },
      { q: "Xem được gì trước khi mua?", a: "Câu hỏi và bài viết miễn phí đọc được ngay, không cần trả tiền:", links: true },
    ],
    freeQuestions: "Câu hỏi miễn phí",
    freePosts: "Bài viết miễn phí",
    exit: {
      title: "Bạn chưa thanh toán vì sao?",
      body: "Một chạm thôi, giúp SteelReed sửa đúng chỗ.",
      reasons: { expensive: "Đắt", not_now: "Chưa cần ngay", no_trust: "Chưa tin", payment_error: "Lỗi thanh toán", other: "Khác" } satisfies Record<ExitReason, string>,
      skip: "Bỏ qua",
    },
  },
  en: {
    proof: {
      members: (n: string) => `${n} members`,
      gradedThisWeek: (n: string) => `${n} answers graded by AI this week`,
      passedThisWeek: (n: string) => `${n} exercises and labs passed this week`,
      paidMembers: (n: string) => `${n} people bought Pro`,
    },
    weekTry: "Try first",
    weekTryLine: (price: string) => `Try 7 days first, upgrade if you like it: buy a longer plan within 7 days and the ${price} you paid comes off the new order.`,
    weekCredited: (amount: string) => `${amount} from your 7-day plan deducted`,
    facts: {
      title: "How payment works",
      bank: "VietQR bank transfer, no card details on the web.",
      auto: "Pro opens about 10 seconds after the money arrives.",
      manual: "Pro opens once the transfer is confirmed.",
      mail: "A confirmation email goes out as soon as Pro opens.",
      problem: "Payment problem?",
      report: "Report it",
      or: "or email",
    },
    faqTitle: "Common questions",
    faq: (email: string) => [
      { q: "Does it renew automatically?", a: "No. You pay once for the whole period; no card is stored and nothing is charged again." },
      { q: "What happens when it ends?", a: "Your account goes back to the free plan; your progress and saved items stay. Buy a new plan to continue." },
      { q: "I have Pro. What if I buy Max?", a: "The Pro you have left pauses and resumes when Max ends, with the same number of days. No Pro day is lost." },
      { q: "Are there refunds?", a: `Payments are final; the site does not promise refunds. Paid twice or by mistake: email ${email} with the order code within 7 days, each case is looked at individually.` },
      { q: "Paid but Pro hasn't opened?", a: `Reload this page. If it still hasn't, use Report it or email ${email} with the transfer memo.` },
      { q: "What can I see before buying?", a: "Free questions and posts are open right now, no payment needed:", links: true },
    ],
    freeQuestions: "Free questions",
    freePosts: "Free posts",
    exit: {
      title: "Why not pay now?",
      body: "One tap, so SteelReed can fix the right thing.",
      reasons: { expensive: "Too expensive", not_now: "Not needed yet", no_trust: "Not sure I trust it", payment_error: "Payment problem", other: "Something else" } satisfies Record<ExitReason, string>,
      skip: "Skip",
    },
  },
};

export function trustStrings(locale: Locale) {
  return strings[locale];
}

// Các số thật đáng hiện (API đã bỏ số dưới 20), theo thứ tự cố định.
export function proofItems(proof: SiteProof | null | undefined, locale: Locale): string[] {
  if (!proof) return [];
  const t = strings[locale].proof;
  const format = new Intl.NumberFormat(intlLocale(locale));
  const keys = ["members", "gradedThisWeek", "passedThisWeek", "paidMembers"] as const;
  return keys.flatMap((key) => {
    const value = proof[key];
    return typeof value === "number" && value >= 20 ? [t[key](format.format(Math.floor(value)))] : [];
  });
}

// Gói 7 ngày được làm nổi cho người chưa từng trả tiền (không phải Pro trọn đời): nhãn "Thử trước" + một dòng giải thích.
export function weekHighlight(plans: ProPlan[], neverPaid: boolean | undefined, locale: Locale): { code: string; badge: string; line: string } | null {
  const week = plans.find((plan) => plan.code === WEEK_PLAN);
  if (!week || neverPaid !== true) return null;
  const t = strings[locale];
  return { code: week.code, badge: t.weekTry, line: t.weekTryLine(formatThousands(week.priceVnd)) };
}

// "Đã trừ 19k từ gói 7 ngày" cho một gói (status) hay một đơn (weekCredit + creditVnd).
export function weekCreditLine(amountVnd: number | null | undefined, locale: Locale): string | null {
  return amountVnd && amountVnd > 0 ? strings[locale].weekCredited(formatThousands(amountVnd)) : null;
}

export function isExitReason(value: string): value is ExitReason {
  return (EXIT_REASONS as readonly string[]).includes(value);
}
