import "server-only";
import { cacheLife } from "next/cache";
import type { Locale } from "@/lib/i18n";
import { parseDeals, type AutoDeal } from "../auto-deal";
import type { ProCombo, ProPlan, SiteProof } from "../types";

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

// Số thật cho /pro (thành viên, câu AI chấm và bài qua trong tuần, người đã mua): cùng GET /api/pro/plans, cache như giá.
// Có sẵn trong HTML nên không đẩy trang khi hiện. Lỗi / lúc build: null (không hiện dòng số).
export async function getPublicProof(locale: Locale): Promise<SiteProof | null> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  return fetchPublicProof(locale);
}

export async function fetchPublicProof(locale: Locale, doFetch: typeof fetch = fetch): Promise<SiteProof | null> {
  try {
    const response = await doFetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/pro/plans?locale=${locale}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { proof?: SiteProof | null };
    return body.proof && typeof body.proof === "object" ? body.proof : null;
  } catch {
    return null;
  }
}

// Giá đang bán cho người chưa đăng nhập: các gói, combo, và giá mà server tự áp khi tạo đơn (deals, chỉ mã công khai của
// site). Cho /pro và màn đăng ký của người vừa chọn gói. Lỗi / lúc build: null.
export type PublicPricing = { plans: ProPlan[]; combo: ProCombo | null; deals: AutoDeal[] };

export async function getPublicPricing(locale: Locale): Promise<PublicPricing | null> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  return fetchPublicPricing(locale);
}

export async function fetchPublicPricing(locale: Locale, doFetch: typeof fetch = fetch): Promise<PublicPricing | null> {
  try {
    const response = await doFetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/pro/plans?locale=${locale}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { plans?: ProPlan[]; combo?: ProCombo | null; deals?: unknown };
    return Array.isArray(body.plans) ? { plans: body.plans, combo: body.combo ?? null, deals: parseDeals(body.deals) } : null;
  } catch {
    return null;
  }
}
