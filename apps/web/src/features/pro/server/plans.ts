import "server-only";
import { cacheLife } from "next/cache";
import type { Locale } from "@/lib/i18n";
import type { ProPlan } from "../types";

// Bảng giá cho HTML của /pro: GET /api/pro/plans công khai và đã có cache ở API; trang giữ thêm vài phút ("use cache").
// API chậm hay lỗi (và lúc build: máy CI không thấy API) thì trả null: trang vẫn dựng, trình duyệt tự tải giá như trước.
export async function getPublicPlans(locale: Locale): Promise<ProPlan[] | null> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  return fetchPublicPlans(locale);
}

export async function fetchPublicPlans(locale: Locale, doFetch: typeof fetch = fetch): Promise<ProPlan[] | null> {
  try {
    const response = await doFetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/pro/plans?locale=${locale}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { plans?: ProPlan[] };
    return Array.isArray(body.plans) ? body.plans : null;
  } catch {
    return null;
  }
}
