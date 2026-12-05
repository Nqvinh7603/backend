import { createHash } from "node:crypto";

// Ai được xem trước mục đang ẩn: người có quyền content.manage (hỏi GET /api/me, nhớ vài giây theo mã băm phiên).
// Chỉ hỏi khi có người mở đúng một mục ẩn, nên không thêm gì vào đường đi của trang thường.
export function createPreviewAccess({ origin, fetch: doFetch = fetch, ttlMs = 5_000, maxEntries = 500, timeoutMs = 1_500 }: { origin: string; fetch?: typeof fetch; ttlMs?: number; maxEntries?: number; timeoutMs?: number }) {
  const cache = new Map<string, { allowed: boolean; expiresAt: number }>();

  async function ask(sessionId: string) {
    try {
      const response = await doFetch(`${origin}/api/me`, { headers: { Cookie: `SESSION=${sessionId}`, Accept: "application/json" }, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return false;
      const me = (await response.json()) as { permissions?: string[] };
      return Boolean(me.permissions?.includes("content.manage"));
    } catch {
      return false;
    }
  }

  return async function canPreview(sessionId: string | undefined): Promise<boolean> {
    if (!sessionId) return false;
    const key = createHash("sha256").update(sessionId).digest("base64url");
    const hit = cache.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.allowed;
    const allowed = await ask(sessionId);
    cache.delete(key);
    cache.set(key, { allowed, expiresAt: Date.now() + ttlMs });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value!);
    return allowed;
  };
}

const POST_VARIANTS = new Set(["index", "teaser"]);

// Trang chi tiết nào ứng với URL (đã chuẩn hoá bằng normalizeGatePath): /posts/<slug>, /interview/<chủ đề>/<slug>.
// Bài còn hai biến thể cùng một mục: /posts/<slug>/index (file .rsc / .txt của Next: /posts/x/index.rsc chuẩn hoá thành
// …/index, trước 05/12/2026 lọt qua nên đọc được bài ẩn) và /posts/<slug>/teaser (route phần đầu bài của bài Pro).
export function contentTarget(normalizedPath: string): { type: "post" | "question"; slug: string } | null {
  const parts = normalizedPath.split("/").filter(Boolean);
  if (parts[0] === "posts" && (parts.length === 2 || (parts.length === 3 && POST_VARIANTS.has(parts[2])))) return { type: "post", slug: parts[1] };
  if (parts[0] === "interview" && parts.length === 3 && parts[1] !== "answers") return { type: "question", slug: parts[2] };
  return null;
}

// /posts/<slug>/teaser gõ thẳng (route nội bộ của bản phần đầu bài): proxy đưa về URL bài.
export function postTeaserTarget(normalizedPath: string): string | null {
  const parts = normalizedPath.split("/").filter(Boolean);
  return parts[0] === "posts" && parts.length === 3 && parts[2] === "teaser" ? parts[1] : null;
}
