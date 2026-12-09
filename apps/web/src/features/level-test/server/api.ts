import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { contentApi } from "@/features/content/server/api";
import { isResultId, isTestLevel, type SharedResult } from "../scoring";

// Gọi API phía server cho bài Kiểm tra trình độ.

// Kết quả công khai (trang chia sẻ + ảnh og): cấp độ, điểm, dấu xác thực, hạng tuần. Cache 5 phút như API.
// Không có / chưa nộp là null (trang 404). Lỗi mạng / 5xx thì ném ra, không cache kết quả rỗng.
export async function getSharedResult(id: string): Promise<SharedResult | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(`level-test:${id}`);
  if (!isResultId(id)) return null;
  const response = await fetch(`${contentApi().origin}/api/level-test/results/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`level test ${id}: HTTP ${response.status}`);
  const body = (await response.json()) as SharedResult;
  return isTestLevel(body.level) ? body : null;
}

// Gọi API thay mặt trình duyệt (route /level-test/q|review/): chuyển nguyên cookie phiên, API tự kiểm quyền chủ bài và cờ.
export async function asMember<T>(request: Request, path: string): Promise<{ status: number; body: T | null }> {
  try {
    const response = await fetch(`${contentApi().origin}/api${path}`, {
      headers: { Accept: "application/json", Cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    return { status: response.status, body: response.ok ? ((await response.json()) as T) : null };
  } catch {
    return { status: 503, body: null };
  }
}
