import { withDeals, type AutoDeal } from "@/features/pro/auto-deal";
import { AI_ANSWERS_PER_DAY } from "@/features/pro/limits";
import { comboAsPlan, isDayPlan, isLifetime, planOrder, type ProCombo, type ProPlan } from "@/features/pro/types";
import { planPrice, type VoucherQuote } from "@/features/pro/voucher";
import type { Locale } from "@/lib/i18n";
import type { CartEntry } from "./store";

// Mọi món đặt được ở giỏ hàng, một dạng chung. Hàm thuần: giá do API đưa vào, ở đây không ghi giá nào.
export type CartKind = "pro" | "max" | "combo" | "course" | "notebook";
export type CartCourse = { slug: string; plan: string; name: string; priceVnd: number; listPriceVnd: number };
export type CartNotebook = { id: string; plan: string; name: string; priceVnd: number };
export type CartProduct = { key: string; plan: string; notebook?: string; course?: string; kind: CartKind; name: string; price: number; regular: number; term: string; months: number; isForever: boolean; includes: string[]; voucher?: string; takesVoucher: boolean };

const TEXT = {
  vi: {
    days: (n: number) => `${n} ngày`,
    months: (n: number) => `${n} tháng`,
    forever: "Dùng mãi, mua một lần",
    pro: ["Đáp án đầy đủ của các câu hỏi Pro", "Bài viết, bài học và bài tập Pro", `AI chấm ${AI_ANSWERS_PER_DAY.pro} câu trả lời mỗi ngày`],
    max: ["Toàn bộ quyền lợi của gói Pro", "Mọi khoá học thực chiến", "Mọi bài Review PR và lab xử lý sự cố", `AI chấm ${AI_ANSWERS_PER_DAY.max} câu trả lời mỗi ngày`],
    combo: (n: number) => [`Pro ${n} tháng`, "Trọn bộ sổ tay, dùng mãi"],
    course: ["Mọi chương đã có và chương thêm sau này", "Code khởi đầu và code lời giải để tải về"],
    notebook: ["Đọc trên web trong tài khoản của bạn"],
    notebooks: ["Trọn bộ sổ tay hiện có", "Đọc trên web trong tài khoản của bạn"],
  },
  en: {
    days: (n: number) => `${n} days`,
    months: (n: number) => (n === 1 ? "1 month" : `${n} months`),
    forever: "Yours for good, one payment",
    pro: ["Full answers to the Pro questions", "Pro posts, lessons and exercises", `${AI_ANSWERS_PER_DAY.pro} AI-graded answers a day`],
    max: ["Everything in Pro", "Every hands-on course", "Every PR review and incident lab", `${AI_ANSWERS_PER_DAY.max} AI-graded answers a day`],
    combo: (n: number) => [`Pro for ${n} months`, "All notebooks, yours for good"],
    course: ["Every published chapter and the ones added later", "Starter and solution code to download"],
    notebook: ["Read it on the web in your account"],
    notebooks: ["Every current notebook", "Read them on the web in your account"],
  },
} as const;

export type CartCatalog = { plans: ProPlan[]; deals: AutoDeal[]; combo: ProCombo | null; courses: CartCourse[]; notebooks: CartNotebook[] };

export function buildProducts(locale: Locale, catalog: CartCatalog, quote?: VoucherQuote | null, now?: number): CartProduct[] {
  const t = TEXT[locale];
  const plans = withDeals(catalog.plans, catalog.deals).sort(planOrder).map((plan): CartProduct => {
    const { price, regular, applied, error } = planPrice(plan, quote, now);
    const isMax = plan.tier === "MAX";
    return {
      key: plan.code,
      plan: plan.code,
      kind: isMax ? "max" : "pro",
      name: plan.name,
      price,
      regular,
      term: isLifetime(plan) ? t.forever : isDayPlan(plan) ? t.days(plan.days!) : t.months(plan.months),
      months: isLifetime(plan) || isDayPlan(plan) ? 0 : plan.months,
      isForever: isLifetime(plan),
      includes: [...(isMax ? t.max : t.pro)],
      voucher: quote && applied === "voucher" && !error ? quote.code : undefined,
      takesVoucher: true,
    };
  });
  const combo = catalog.combo ? [comboAsPlan(catalog.combo)].map((plan): CartProduct => ({ key: plan.code, plan: plan.code, kind: "combo", name: plan.name, price: plan.priceVnd, regular: plan.priceVnd, term: t.months(plan.months), months: plan.months, isForever: false, includes: t.combo(plan.months), takesVoucher: false })) : [];
  const courses = catalog.courses.map((course): CartProduct => ({ key: course.plan, plan: course.plan, course: course.slug, kind: "course", name: course.name, price: course.priceVnd, regular: Math.max(course.listPriceVnd, course.priceVnd), term: t.forever, months: 0, isForever: true, includes: [...t.course], takesVoucher: false }));
  const notebooks = catalog.notebooks.map((book): CartProduct => ({ key: `notebook:${book.id}`, plan: book.plan, notebook: book.id, kind: "notebook", name: book.name, price: book.priceVnd, regular: book.priceVnd, term: t.forever, months: 0, isForever: true, includes: [...(book.id === "all" ? t.notebooks : t.notebook)], takesVoucher: false }));
  return [...plans.filter(({ kind }) => kind === "pro"), ...plans.filter(({ kind }) => kind === "max"), ...combo, ...courses, ...notebooks];
}

export function findProduct(products: CartProduct[], entry: CartEntry | null): CartProduct | null {
  if (!entry) return null;
  return products.find((item) => (entry.notebook ? item.notebook === entry.notebook : item.plan === entry.plan)) ?? null;
}

export const entryOf = (product: CartProduct, voucher?: string): CartEntry => ({ ...(product.notebook ? { notebook: product.notebook } : { plan: product.plan }), ...(voucher ? { voucher } : {}) });
