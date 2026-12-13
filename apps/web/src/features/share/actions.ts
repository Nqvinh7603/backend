"use server";

import { revalidateTag } from "next/cache";
import { isShareId } from "./result-card";
import { shareTag } from "./server/result-api";

// Gọi sau khi chủ nhân xoá thẻ (DELETE /api/shares/<mã>): bỏ bản cache của trang /s/<mã>/ và ảnh /card/s/<mã> để lần mở kế
// tiếp thấy "đã xoá" ngay thay vì đợi 5 phút. Chỉ làm mới khi API xác nhận thẻ đã xoá (410), nên ai gọi cũng vô hại.
export async function revalidateDeletedShare(id: string): Promise<boolean> {
  if (!isShareId(id)) return false;
  try {
    const response = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/shares/${id}`, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(2_000) });
    if (response.status !== 410) return false;
  } catch {
    return false;
  }
  revalidateTag(shareTag(id), { expire: 0 });
  return true;
}
