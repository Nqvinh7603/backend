import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { contentApi } from "@/features/content/server/api";
import { isDuelCode, type DuelResult } from "../model";

// Kết quả công khai của một trận đã xong (thẻ og và metadata của trang phòng). Chưa xong / không có là null.
// Lỗi mạng / 5xx thì ném ra, không cache kết quả rỗng.
export async function getDuelResult(code: string): Promise<DuelResult | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 60, expire: 3600 });
  cacheTag(`duel:${code}`);
  if (!isDuelCode(code)) return null;
  const response = await fetch(`${contentApi().origin}/api/duels/${code}/result`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`duel ${code}: HTTP ${response.status}`);
  return (await response.json()) as DuelResult;
}
