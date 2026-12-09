import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { contentApi } from "@/features/content/server/api";
import { isResultId, isTestLevel, type AttemptItem, type SharedResult } from "../scoring";

// Gọi API phía server cho bài Kiểm tra trình độ.

// Kết quả công khai (trang chia sẻ + ảnh og): chỉ cấp độ và điểm. Cache 5 phút như API (kết quả đã nộp không đổi nữa).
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

// Câu đã rút của một lượt đang làm (API nội bộ, CONTENT_TOKEN): chỉ slug và chủ đề, để route /level-test/items/ trả chữ câu
// hỏi đúng các câu đó. Không có / đã nộp / API lỗi là null.
export async function getOpenItems(id: string): Promise<AttemptItem[] | null> {
  const { origin, token } = contentApi();
  if (!token || !isResultId(id)) return null;
  try {
    const response = await fetch(`${origin}/api/internal/level-test/attempts/${encodeURIComponent(id)}/items`, {
      headers: { "X-Content-Token": token, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
    return response.ok ? ((await response.json()) as AttemptItem[]) : null;
  } catch {
    return null;
  }
}
