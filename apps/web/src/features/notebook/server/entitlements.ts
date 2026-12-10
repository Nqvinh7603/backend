import { createHash } from "node:crypto";
import type { NotebookEntitlementState } from "../gate";

// Proxy hỏi API "phiên này đọc được những sổ tay nào?" (GET /api/notebooks/entitlements, cùng endpoint với client
// features/pro/notebooks.ts) trước khi trả bản đầy đủ của một cuốn. Cùng kiểu với features/access/server/session-check.ts:
//   ok           200 { notebooks: [...], all }
//   none         401 / 403 / 404 (chưa đăng nhập, hoặc API chưa mở sổ tay cho người này)
//   unavailable  API chậm / lỗi 5xx: không đoán (proxy trả 503)
// Nhớ vài giây theo mã băm của phiên, để mở liền nhiều trang (và prefetch) không hỏi API mỗi lần. Mua xong thì tối đa vài
// giây sau là đọc được.
type Options = {
  origin: string;
  fetch?: typeof fetch;
  now?: () => number;
  ttlMs?: number;
  maxEntries?: number;
  timeoutMs?: number;
};

export function createEntitlementChecker({ origin, fetch: doFetch = fetch, now = Date.now, ttlMs = 5_000, maxEntries = 1_000, timeoutMs = 1_500 }: Options) {
  const cache = new Map<string, { value: NotebookEntitlementState; expiresAt: number }>();

  async function ask(sessionId: string): Promise<NotebookEntitlementState> {
    try {
      const response = await doFetch(`${origin}/api/notebooks/entitlements`, {
        headers: { Cookie: `SESSION=${sessionId}`, Accept: "application/json" },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 401 || response.status === 403 || response.status === 404) return { state: "none" };
      if (response.status !== 200) return { state: "unavailable" };
      const body = (await response.json().catch(() => null)) as {
        notebooks?: unknown;
        all?: unknown;
      } | null;
      const notebooks = Array.isArray(body?.notebooks) ? body.notebooks.filter((id): id is string => typeof id === "string") : [];
      return { state: "ok", notebooks, all: body?.all === true };
    } catch {
      return { state: "unavailable" };
    }
  }

  return async function entitlements(sessionId: string | undefined): Promise<NotebookEntitlementState> {
    if (!sessionId) return { state: "none" };
    const key = createHash("sha256").update(sessionId).digest("base64url");
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) return hit.value;
    const value = await ask(sessionId);
    if (value.state !== "unavailable") {
      cache.delete(key);
      cache.set(key, { value, expiresAt: now() + ttlMs });
      while (cache.size > maxEntries) cache.delete(cache.keys().next().value!);
    }
    return value;
  };
}
