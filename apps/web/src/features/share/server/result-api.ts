import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { contentApi } from "@/features/content/server/api";
import { isShareId, type ResultShare } from "../result-card";

/** Chủ nhân đã xoá thẻ (API trả 410): trang nói rõ "đã xoá", ảnh og không vẽ kết quả nữa. */
export const SHARE_DELETED = "deleted";

export function shareTag(id: string) {
  return `share:${id}`;
}

// Thẻ kết quả công khai (trang /s/<mã>/ và ảnh og). Thẻ là ảnh chụp, không đổi sau khi tạo: cache 5 phút như API, hết hạn 1 giờ.
// Xoá thẻ thì hộp thoại gọi revalidateDeletedShare (actions.ts) để bỏ bản cache ngay. Không có là null (404), đã xoá là
// SHARE_DELETED. Lỗi mạng / 5xx thì ném ra, không cache kết quả rỗng.
export async function getResultShare(id: string): Promise<ResultShare | typeof SHARE_DELETED | null> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 300, expire: 3600 });
  cacheTag(shareTag(id));
  if (!isShareId(id)) return null;
  const response = await fetch(`${contentApi().origin}/api/shares/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (response.status === 410) return SHARE_DELETED;
  if (!response.ok) throw new Error(`share ${id}: HTTP ${response.status}`);
  const body = (await response.json()) as ResultShare;
  return body.aiGrade || body.levelTest ? body : null;
}
