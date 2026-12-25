"use server";

import { revalidateTag } from "next/cache";
import { cookies } from "next/headers";
import { SITE_OWNER_TAG } from "./site-owner";

// Gọi sau khi lưu ở Quản trị: làm mới chân trang ngay. Chỉ người đọc được cài đặt ở API (settings.manage) mới có tác dụng.
export async function revalidateSiteOwner(): Promise<boolean> {
  const session = (await cookies()).get("SESSION")?.value;
  if (!session) return false;
  try {
    const response = await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/admin/settings/site-owner`, { headers: { Accept: "application/json", Cookie: `SESSION=${session}` }, cache: "no-store", signal: AbortSignal.timeout(2_000) });
    if (!response.ok) return false;
  } catch {
    return false;
  }
  revalidateTag(SITE_OWNER_TAG, { expire: 0 });
  return true;
}
