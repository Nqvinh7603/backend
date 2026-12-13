import "server-only";
import { cacheLife } from "next/cache";
import type { Locale } from "@/lib/i18n";
import { notebookPrices } from "../policy";

// Giá rẻ nhất một cuốn sổ tay (GET /api/notebooks/catalog, công khai) cho dòng "Sổ tay từ …" dưới hero trang chủ: không ghi cứng.
// Giữ một giờ để trang chủ không dựng lại mỗi phút. Lúc build (CI không thấy API) hay API lỗi thì null: dòng đó bỏ giá.
export async function getNotebookFromPrice(locale: Locale): Promise<number | null> {
  "use cache";
  cacheLife("hours");
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  const origin = process.env.API_ORIGIN ?? "http://localhost:8080";
  try {
    const response = await fetch(`${origin}/api/notebooks/catalog?locale=${locale}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    if (!response.ok) return null;
    return notebookPrices((await response.json()) as { notebooks?: { priceVnd: number }[] })?.min ?? null;
  } catch {
    return null;
  }
}
