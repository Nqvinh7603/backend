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

// Trang chi tiết nào ứng với URL (đã chuẩn hoá bằng normalizeGatePath): /posts/<slug>, /interview/<chủ đề>/<slug>.
export function contentTarget(normalizedPath: string): { type: "post" | "question"; slug: string } | null {
  const parts = normalizedPath.split("/").filter(Boolean);
  if (parts[0] === "posts" && parts.length === 2) return { type: "post", slug: parts[1] };
  if (parts[0] === "interview" && parts.length === 3 && parts[1] !== "answers") return { type: "question", slug: parts[2] };
  return null;
}
