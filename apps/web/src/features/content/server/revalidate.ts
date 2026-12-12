import "server-only";
import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { CONTENT_STATUS_TAG } from "../status";
import { contentApi, pushCatalog } from "./api";
import { syncReferences } from "./references";
import { sourceItems, toCatalog } from "./source";

// POST /internal/content-status/ (chỉ proxy của chính tiến trình này gọi, kèm X-Content-Token):
// làm hết hạn mọi trang mang tag "content-status" ({ expire: 0 }: lần mở kế tiếp dựng lại, không trả bản cũ),
// rồi đẩy danh mục Markdown lên API khi hash ở API khác hash của bản build này.
export async function handleRevalidate(request: Request): Promise<Response> {
  const { token } = contentApi();
  const given = request.headers.get("x-content-token") ?? "";
  if (!token || given.length !== token.length || !timingSafeEqual(Buffer.from(given), Buffer.from(token))) return new Response(null, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { catalogHash?: string | null };
  revalidateTag(CONTENT_STATUS_TAG, { expire: 0 });
  const { hash, entries } = toCatalog(await sourceItems());
  const pushed = body.catalogHash === hash ? false : await pushCatalog(hash, entries);
  // Đáp án tham chiếu cho AI chấm: một lần mỗi tiến trình, không chặn phản hồi.
  void syncReferences();
  return Response.json({ catalogHash: hash, pushed }, { headers: { "Cache-Control": "no-store" } });
}
