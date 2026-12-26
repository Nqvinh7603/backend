import "server-only";
import { cookies } from "next/headers";
import { cacheLife } from "next/cache";
import { SESSION_COOKIE } from "@/features/access/gate";
import { VIEW_AS_COOKIE } from "@/features/access/view-as";
import type { ChapterPreview, ChapterText, CourseOutline } from "../types";

// Đọc khoá học từ API bằng phiên của chính người xem, mỗi lượt mở một lần, không nhớ đệm: quyền đọc do API quyết.
// "Xem với vai trò": không gửi phiên quản trị, nên thấy như khách.
export type Loaded<T> = { state: "ok"; data: T } | { state: "forbidden" } | { state: "not_found" } | { state: "unavailable" };

const origin = () => process.env.API_ORIGIN ?? "http://localhost:8080";

async function load<T>(path: string): Promise<Loaded<T>> {
  const jar = await cookies();
  const session = jar.get(VIEW_AS_COOKIE) ? undefined : jar.get(SESSION_COOKIE)?.value;
  try {
    const response = await fetch(`${origin()}/api/courses/${path}`, {
      headers: { Accept: "application/json", ...(session ? { Cookie: `${SESSION_COOKIE}=${session}` } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (response.ok) return { state: "ok", data: (await response.json()) as T };
    if (response.status === 403) return { state: "forbidden" };
    return response.status === 404 ? { state: "not_found" } : { state: "unavailable" };
  } catch {
    return { state: "unavailable" };
  }
}

export const getOutline = (slug: string) => load<CourseOutline>(slug);
export const getChapter = (slug: string, number: number) => load<ChapterText>(`${slug}/chapters/${number}`);
export const getPreview = (slug: string, number: number) => load<ChapterPreview>(`${slug}/chapters/${number}/preview`);

// Cho trang giá (tĩnh, ai cũng xem): khoá học đã mở cho Mọi người chưa, và giá. Hỏi không kèm phiên, nên trước khi ra mắt luôn null.
export async function getPublicCourse(slug: string): Promise<{ priceVnd: number | null } | null> {
  "use cache";
  cacheLife("minutes");
  if (process.env.NEXT_PHASE === "phase-production-build") return null;
  try {
    const response = await fetch(`${origin()}/api/courses/${slug}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(1_500) });
    return response.ok ? { priceVnd: ((await response.json()) as CourseOutline).priceVnd } : null;
  } catch {
    return null;
  }
}
