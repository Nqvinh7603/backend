import { api } from "@/features/api/client";
import { COURSE_SLUGS } from "@/features/course/gate";
import { parseDeals } from "@/features/pro/auto-deal";
import { getNotebookCatalog } from "@/features/pro/notebooks";
import type { ProCombo, ProPlan } from "@/features/pro/types";
import type { CourseOutline } from "@/features/course/types";
import type { Locale } from "@/lib/i18n";
import type { CartCatalog } from "./products";

// Dự phòng khi HTML không có giá (dựng lúc API chưa trả lời): trình duyệt tự đọc đúng các nguồn mà server/products.ts đọc.
export async function loadCatalog(locale: Locale): Promise<CartCatalog> {
  const [pricing, books, ...outlines] = await Promise.all([
    api<{ plans: ProPlan[]; combo?: ProCombo | null; deals?: unknown }>(`/pro/plans?locale=${locale}`),
    getNotebookCatalog(locale).catch(() => null),
    ...COURSE_SLUGS.map((slug) => api<CourseOutline>(`/courses/${slug}`).catch(() => null)),
  ]);
  if (!Array.isArray(pricing.plans)) throw new Error("no plans");
  return {
    plans: pricing.plans,
    deals: parseDeals(pricing.deals),
    combo: pricing.combo ?? null,
    courses: outlines.flatMap((item) => (item?.plan && item.priceVnd ? [{ slug: item.slug, plan: item.plan, name: item.title, priceVnd: item.priceVnd, listPriceVnd: item.listPriceVnd ?? item.priceVnd }] : [])),
    notebooks: [...(books?.combo ? [books.combo] : []), ...(books?.notebooks ?? [])],
  };
}
