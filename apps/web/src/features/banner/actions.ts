"use server";

import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { BANNER_TAG } from "./banner";

// Gọi từ tab Hệ thống › Banner sau khi lưu: làm mới bản cache của banner ngay. Chỉ người đọc được danh sách banner ở API
// (quyền settings.manage, kiểm bằng chính cookie phiên của họ) mới làm mới được; người khác gọi thì không có tác dụng.
export async function revalidateSiteBanner(): Promise<boolean> {
  const jar = await cookies();
  const session = jar.get("SESSION")?.value;
  if (!session) return false;
  try {
    const response = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/admin/banners`, { headers: { Accept: "application/json", Cookie: `SESSION=${session}` }, cache: "no-store", signal: AbortSignal.timeout(2_000) });
    if (!response.ok) return false;
  } catch {
    return false;
  }
  revalidateTag(BANNER_TAG, { expire: 0 });
  return true;
}
