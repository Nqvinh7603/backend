import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { contentApi } from "@/features/content/server/api";
import { isShareId, type ResultShare } from "../result-card";

// Thẻ kết quả công khai (trang /s/<mã>/ và ảnh og). Thẻ là ảnh chụp, không đổi sau khi tạo: cache 5 phút như API, hết hạn 1 giờ.
// Không có là null (404). Lỗi mạng / 5xx thì ném ra, không cache kết quả rỗng.
export async function getResultShare(id: string): Promise<ResultShare | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(`share:${id}`);
  if (!isShareId(id)) return null;
  const response = await fetch(`${contentApi().origin}/api/shares/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`share ${id}: HTTP ${response.status}`);
  const body = (await response.json()) as ResultShare;
  return body.aiGrade || body.levelTest ? body : null;
}
