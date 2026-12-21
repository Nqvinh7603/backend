import { createHash } from "node:crypto";

// Ghi một lượt mở đáp án của câu pro (bí kíp) trước khi proxy trả trang: với người Pro, API đếm số câu khác nhau
// trong ngày (Postgres, duy nhất theo người + câu + ngày) và từ chối khi quá hạn mức; với thành viên chưa Pro, API trừ một
// lượt dùng thử Pro của ngày (câu đã mở hôm nay không tính lại) hoặc trả pro_required khi hết lượt. Ghi ở proxy chứ không ở trình duyệt,
// nên chặn request này cũng không đọc được đáp án: không có "được phép" thì không có trang.
//   allowed       ghi xong (hoặc câu đã mở hôm nay): trả trang đầy đủ
//   limit         đủ hạn mức hôm nay: trang báo hết lượt tới mai (resetAt)
//   pro_required  hết Pro giữa chừng: trả bản xem trước
//   invalid       phiên không còn
//   unavailable   API lỗi / quá giờ: không trả nội dung (fail closed)
export type ViewDecision = { kind: "allowed" } | { kind: "limit"; resetAt?: string } | { kind: "pro_required" } | { kind: "invalid" } | { kind: "unavailable" };
// purpose "mock": đáp án lật trong buổi Phỏng vấn thử (thành viên chưa Pro dùng lượt của buổi thử, không tốn lượt mở câu).
// access: "pro_only" (và "max") thì API không bao giờ dùng lượt thử (proxy đã chặn trước, đây là lớp thứ hai); "max" thì
// API còn đòi quyền đọc câu Max (403 max_required với Pro thường).
export type ViewInput = { question: string; access?: string; ip: string; country?: string | null; userAgent?: string | null; purpose?: "mock" };

type Options = { origin: string; token: string; fetch?: typeof fetch; now?: () => number; ttlMs?: number; maxEntries?: number; timeoutMs?: number };

export function createViewRecorder({ origin, token, fetch: doFetch = fetch, now = Date.now, ttlMs = 60_000, maxEntries = 5_000, timeoutMs = 1_500 }: Options) {
  // Lượt đã được phép nhớ một phút theo (phiên, câu): HTML rồi RSC của cùng một lần mở không hỏi API hai lần.
  // Lượt bị từ chối không nhớ: hạn mức là việc của API.
  const allowed = new Map<string, number>();

  async function ask(sessionId: string, input: ViewInput): Promise<ViewDecision> {
    if (!token) return { kind: "unavailable" };
    try {
      const response = await doFetch(`${origin}/api/internal/pro/views`, {
        method: "POST",
        headers: { Cookie: `SESSION=${sessionId}`, "X-Content-Token": token, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 200) return { kind: "allowed" };
      if (response.status === 401) return { kind: "invalid" };
      const problem = (await response.json().catch(() => null)) as { error?: string; resetAt?: string } | null;
      if (response.status === 429 && problem?.error === "daily_limit") return { kind: "limit", resetAt: problem.resetAt };
      // max_required: câu chỉ có ở Pro Max, người Pro thường; proxy khoá như pro_required (trang khoá đã biết là câu Max).
      if (response.status === 403 && (problem?.error === "pro_required" || problem?.error === "max_required")) return { kind: "pro_required" };
      return { kind: "unavailable" };
    } catch {
      return { kind: "unavailable" };
    }
  }

  return async function record(sessionId: string, input: ViewInput): Promise<ViewDecision> {
    const key = createHash("sha256").update(`${sessionId}\n${input.question}\n${input.purpose ?? ""}`).digest("base64url");
    const until = allowed.get(key);
    if (until && until > now()) return { kind: "allowed" };
    if (until) allowed.delete(key);
    const decision = await ask(sessionId, input);
    if (decision.kind === "allowed") {
      allowed.set(key, now() + ttlMs);
      while (allowed.size > maxEntries) allowed.delete(allowed.keys().next().value!);
    }
    return decision;
  };
}
