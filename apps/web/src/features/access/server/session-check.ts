import { createHash } from "node:crypto";

// Proxy hỏi Spring Boot "cookie SESSION này còn là một phiên hợp lệ không?" trước khi trả trang cần đăng nhập.
// Cookie chỉ có mặt là chưa đủ: ai cũng tự đặt được SESSION=x.
//   valid        204: phiên của một người dùng đang hoạt động
//   invalid      401/403: không có phiên, phiên hết hạn hoặc tài khoản bị khoá → đi đăng nhập
//   unavailable  API không trả lời kịp hoặc lỗi 5xx → không trả nội dung (fail closed), hiện trang báo lỗi
export type SessionState = "valid" | "invalid" | "unavailable";

type Options = {
  origin: string;
  fetch?: typeof fetch;
  now?: () => number;
  // Kết quả được nhớ vài giây theo mã băm của phiên, để mở liền nhiều trang (và prefetch) không hỏi API mỗi lần.
  ttlMs?: number;
  maxEntries?: number;
  timeoutMs?: number;
};

export function createSessionChecker({ origin, fetch: doFetch = fetch, now = Date.now, ttlMs = 5_000, maxEntries = 1_000, timeoutMs = 1_500 }: Options) {
  const cache = new Map<string, { state: SessionState; expiresAt: number }>();
  const inFlight = new Map<string, Promise<SessionState>>();

  async function ask(sessionId: string): Promise<SessionState> {
    try {
      const response = await doFetch(`${origin}/api/auth/session`, {
        headers: { Cookie: `SESSION=${sessionId}`, Accept: "application/json" },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 204 || response.status === 200) return "valid";
      if (response.status === 401 || response.status === 403) return "invalid";
      return "unavailable";
    } catch {
      return "unavailable";
    }
  }

  function remember(key: string, state: SessionState) {
    // Lỗi tạm thời không nhớ: lần sau hỏi lại ngay.
    if (state === "unavailable") return;
    cache.delete(key);
    cache.set(key, { state, expiresAt: now() + ttlMs });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value!);
  }

  return async function check(sessionId: string | undefined): Promise<SessionState> {
    if (!sessionId) return "invalid";
    const key = createHash("sha256").update(sessionId).digest("base64url");
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) return hit.state;
    if (hit) cache.delete(key);
    const pending = inFlight.get(key);
    if (pending) return pending;
    const promise = ask(sessionId).then((state) => {
      remember(key, state);
      inFlight.delete(key);
      return state;
    });
    inFlight.set(key, promise);
    return promise;
  };
}
