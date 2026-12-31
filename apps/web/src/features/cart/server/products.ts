import "server-only";
import { cacheLife } from "next/cache";
import { COURSE_SLUGS } from "@/features/course/gate";
import { courseContent } from "@/features/course/catalog";
import type { CourseOutline } from "@/features/course/types";
import type { NotebookCatalog } from "@/features/pro/notebooks";
import { getPublicPricing } from "@/features/pro/server/plans";
import type { Locale } from "@/lib/i18n";
import type { CartCatalog, CartCourse, CartNotebook } from "../products";

async function read<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api${path}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    return response.ok ? ((await response.json()) as T) : null;
  } catch {
    return null;
  }
}

// Khoá học đang bán (có mã gói và giá) và sổ tay, hỏi không kèm phiên nên chỉ thấy món đã mở cho mọi người. Lúc build: rỗng.
async function getGoods(locale: Locale): Promise<{ courses: CartCourse[]; notebooks: CartNotebook[] }> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return { courses: [], notebooks: [] };
  const [outlines, books] = await Promise.all([Promise.all(COURSE_SLUGS.map((slug) => read<CourseOutline>(`/courses/${slug}`))), read<NotebookCatalog>(`/notebooks/catalog?locale=${locale}`)]);
  const courses = COURSE_SLUGS.flatMap((slug, index) => {
    const outline = outlines[index];
    return outline?.plan && outline.priceVnd ? [{ slug, plan: outline.plan, name: courseContent(slug, locale).title, priceVnd: outline.priceVnd, listPriceVnd: outline.listPriceVnd ?? outline.priceVnd }] : [];
  });
  return { courses, notebooks: [...(books?.combo ? [books.combo] : []), ...(books?.notebooks ?? [])].map(({ id, plan, name, priceVnd }) => ({ id, plan, name, priceVnd })) };
}

// null: API đang lỗi (hoặc lúc build), trang tự tải lại giá ở trình duyệt.
export async function getCartCatalog(locale: Locale): Promise<CartCatalog | null> {
  const [pricing, goods] = await Promise.all([getPublicPricing(locale), getGoods(locale)]);
  return pricing ? { ...pricing, ...goods } : null;
}
