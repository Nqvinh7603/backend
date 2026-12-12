import "server-only";
import { cacheLife } from "next/cache";
import type { LaunchedFeatures } from "@/features/access/server/launched-features";
import type { Locale } from "@/lib/i18n";
import { notebookPrices, type NotebookPrices } from "../policy";
import type { ProCombo, ProPlan } from "../types";

export type PolicyData = { plans: ProPlan[] | null; combo: ProCombo | null; notebooks: NotebookPrices | null; launched: LaunchedFeatures | null };

// Dữ liệu trang Chính sách gói: giá từ cấu hình (GET /api/pro/plans, /api/notebooks/catalog) và cờ đã ra mắt
// (GET /api/features/launched), đều công khai. Giữ vài phút như /pro; lúc build (CI không thấy API) hay API lỗi thì
// phần đó là null: trang vẫn dựng, bảng giá trỏ sang /pro, mục chưa chắc ra mắt thì ẩn.
export async function getPolicyData(locale: Locale): Promise<PolicyData> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return { plans: null, combo: null, notebooks: null, launched: null };
  const origin = process.env.API_ORIGIN ?? "http://localhost:8080";
  const [plans, catalog, launched] = await Promise.all([
    getJson<{ plans?: ProPlan[]; combo?: ProCombo | null }>(`${origin}/api/pro/plans?locale=${locale}`),
    getJson<{ notebooks?: { priceVnd: number }[]; combo?: { priceVnd: number } | null }>(`${origin}/api/notebooks/catalog?locale=${locale}`),
    getJson<{ everyone?: unknown; members?: unknown }>(`${origin}/api/features/launched`),
  ]);
  return {
    plans: Array.isArray(plans?.plans) ? plans.plans : null,
    combo: plans?.combo ?? null,
    notebooks: notebookPrices(catalog),
    launched: launched && Array.isArray(launched.everyone) && Array.isArray(launched.members) ? { everyone: launched.everyone.filter((k) => typeof k === "string"), members: launched.members.filter((k) => typeof k === "string") } : null,
  };
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
