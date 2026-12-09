// Cờ ra mắt chung của Kiểm tra trình độ (GET /api/level-test/enabled), cho khách đi qua proxy: nhớ một phút mỗi tiến trình.
// API lỗi thì trả null (proxy trả 503 thay vì đoán) và không nhớ.
export function createLaunchCheck({ origin, fetch: doFetch = fetch, now = Date.now, ttlMs = 60_000, timeoutMs = 1_500 }: { origin: string; fetch?: typeof fetch; now?: () => number; ttlMs?: number; timeoutMs?: number }) {
  let cached: { value: boolean; expiresAt: number } | null = null;
  return async function launched(): Promise<boolean | null> {
    if (cached && cached.expiresAt > now()) return cached.value;
    try {
      const response = await doFetch(`${origin}/api/level-test/enabled`, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return null;
      const body = (await response.json().catch(() => null)) as { enabled?: unknown } | null;
      const value = body?.enabled === true;
      cached = { value, expiresAt: now() + ttlMs };
      return value;
    } catch {
      return null;
    }
  };
}
