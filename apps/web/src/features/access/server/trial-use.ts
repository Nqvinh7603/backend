import { createHash } from "node:crypto";

// Lượt thử chạy code Pro cho thứ web tự phục vụ (dữ liệu chấm SQL pro, bài dự án pro): proxy hỏi API trước khi trả,
// API trừ một lượt CODE (cùng 3 lượt/ngày với bài Java; mục đã mở hôm nay không tính lại) hoặc trả pro_required.
// Ghi ở proxy, nên chặn request của trình duyệt cũng không lấy được nội dung: không có "được phép" thì không có trang.
//   allowed       Pro, hoặc còn / đã dùng lượt hôm nay
//   pro_required  hết lượt (hoặc bài pro_only): trang khoá / 403
//   invalid       phiên không còn
//   unavailable   API lỗi / quá giờ / API bản cũ chưa có route (404): không trả nội dung (fail closed)
export type TrialDecision = { kind: "allowed" } | { kind: "pro_required" } | { kind: "invalid" } | { kind: "unavailable" };
export type TrialInput = { item: `sql/${string}` | `lab/${string}`; access: "pro" | "pro_only" };

type Options = { origin: string; token: string; fetch?: typeof fetch; now?: () => number; ttlMs?: number; maxEntries?: number; timeoutMs?: number };

export function createTrialRecorder({ origin, token, fetch: doFetch = fetch, now = Date.now, ttlMs = 60_000, maxEntries = 5_000, timeoutMs = 1_500 }: Options) {
  // Lượt đã được phép nhớ một phút theo (phiên, mục): HTML rồi RSC của cùng một lần mở không hỏi API hai lần.
  const allowed = new Map<string, number>();

  async function ask(sessionId: string, input: TrialInput): Promise<TrialDecision> {
    if (!token) return { kind: "unavailable" };
    try {
      const response = await doFetch(`${origin}/api/internal/pro/trials`, {
        method: "POST",
        headers: { Cookie: `SESSION=${sessionId}`, "X-Content-Token": token, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 200) return { kind: "allowed" };
      if (response.status === 401) return { kind: "invalid" };
      const problem = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.status === 403 && problem?.error === "pro_required") return { kind: "pro_required" };
      return { kind: "unavailable" };
    } catch {
      return { kind: "unavailable" };
    }
  }

  return async function use(sessionId: string, input: TrialInput): Promise<TrialDecision> {
    const key = createHash("sha256").update(`${sessionId}\n${input.item}\n${input.access}`).digest("base64url");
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
