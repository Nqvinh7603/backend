import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CONTENT_STATUS_TAG, EMPTY_STATUS_MAP, resolveStatus, toStatusMap, type ContentLang, type ContentType, type Resolved, type StatusFields, type StatusMap } from "../status";
import { fetchSnapshot } from "./api";
import { markStatusMapDegraded } from "./watch";

// Bản đồ trạng thái cho các trang dựng sẵn: MỘT mục cache nhỏ (chỉ các mục đã đổi), gắn tag "content-status".
// Mọi danh sách và trang đọc nó qua đây, nên Next gắn tag vào trang; route /internal/content-status gọi
// revalidateTag(tag) khi version ở API đổi, trang dựng lại ở lần mở kế tiếp và đọc bản đồ mới đúng một lần.
// Lúc build (máy CI không thấy API) và khi API lỗi: bản đồ rỗng (theo frontmatter) với tuổi thọ ngắn, để tự sửa
// khi API trả lời lại mà không cần ai gọi làm mới.
export async function getStatusMap(): Promise<StatusMap> {
  "use cache";
  cacheTag(CONTENT_STATUS_TAG);
  if (process.env.NEXT_PHASE === "phase-production-build") {
    cacheLife("minutes");
    return EMPTY_STATUS_MAP;
  }
  const result = await fetchSnapshot();
  if (result.kind !== "fresh") {
    markStatusMapDegraded();
    cacheLife("minutes");
    return EMPTY_STATUS_MAP;
  }
  cacheLife("max");
  return toStatusMap(result.snapshot);
}

export type StatusResolver = (type: ContentType, slug: string, lang: ContentLang, frontmatter?: StatusFields) => Resolved;

// Dùng trong hàm "use cache": thời điểm tính là lúc dựng mục cache (giờ đăng đã tới thì version ở API đổi → làm mới).
export async function statusResolver(): Promise<StatusResolver> {
  const map = await getStatusMap();
  const now = Date.now();
  return (type, slug, lang, frontmatter) => resolveStatus(map, type, slug, lang, frontmatter, now);
}
