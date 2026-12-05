import { createHash } from "node:crypto";

// Cho thành viên chưa Pro đọc đủ một bài Pro (access pro) bằng lượt đọc thử của ngày: proxy.ts hỏi API
// (POST /api/internal/pro/post-reads) ngay trước khi trả bản đầy đủ thay cho bản phần đầu bài. API trừ một lượt POST
// (mỗi bài một lần mỗi ngày giờ Việt Nam; đọc lại cùng ngày không tính), từ chối bài pro_only, cho Pro / quản trị qua.
//   peek  chỉ hỏi bài đã mở hôm nay chưa, không trừ lượt: dùng cho chuyển trang phía client và prefetch (proxy không phân
//         biệt được hai thứ này), để lướt danh sách bài không tốn lượt. Người đọc tự mở trang (tải cả trang) mới trừ lượt.
//   allowed       trả bản đầy đủ
//   pro_required  trả bản phần đầu bài (bài pro_only, hết lượt, hay peek mà bài chưa mở hôm nay)
//   invalid       phiên không còn: bản phần đầu bài như khách
//   unavailable   API lỗi / quá giờ: bản phần đầu bài (đóng cửa khi nghi ngờ, không lộ bài)
export type PostReadDecision = { kind: "allowed"; remaining?: number | null } | { kind: "pro_required" } | { kind: "invalid" } | { kind: "unavailable" };
export type PostReadInput = { post: string; access: "pro" | "pro_only"; peek?: boolean };

type Options = { origin: string; token: string; fetch?: typeof fetch; now?: () => number; ttlMs?: number; maxEntries?: number; timeoutMs?: number };

export function createPostReader({ origin, token, fetch: doFetch = fetch, now = Date.now, ttlMs = 60_000, maxEntries = 5_000, timeoutMs = 1_500 }: Options) {
  // Lượt đã được phép nhớ một phút theo (phiên, bài): HTML rồi RSC của cùng một lần mở không hỏi API hai lần.
  const allowed = new Map<string, number>();

  async function ask(sessionId: string, input: PostReadInput): Promise<PostReadDecision> {
    if (!token) return { kind: "unavailable" };
    try {
      const response = await doFetch(`${origin}/api/internal/pro/post-reads`, {
        method: "POST",
        headers: { Cookie: `SESSION=${sessionId}`, "X-Content-Token": token, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(input),
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 200) {
        const body = (await response.json().catch(() => null)) as { remaining?: number | null } | null;
        return { kind: "allowed", remaining: body?.remaining ?? null };
      }
      if (response.status === 401) return { kind: "invalid" };
      const problem = (await response.json().catch(() => null)) as { error?: string } | null;
      if (response.status === 403 && problem?.error === "pro_required") return { kind: "pro_required" };
      return { kind: "unavailable" };
    } catch {
      return { kind: "unavailable" };
    }
  }

  return async function read(sessionId: string, input: PostReadInput): Promise<PostReadDecision> {
    const key = createHash("sha256").update(`${sessionId}\n${input.post}\n${input.access}`).digest("base64url");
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

// Người đọc tự mở trang (tải cả trang) chứ không phải chuyển trang phía client / prefetch của Next (RSC): chỉ lúc này mới
// trừ lượt đọc thử. Trình duyệt gửi RSC và prefetch bằng fetch (Sec-Fetch-Dest: empty), mở trang thì "document"; header RSC
// và tham số _rsc thường đã bị Next bỏ trước khi tới proxy, kiểm thêm phòng khi Next đổi. Request không có Sec-Fetch-Dest
// (curl, script kiểm) coi như mở trang: chỉ tốn lượt của chính phiên đó.
export function isDocumentRequest(headers: Headers, search: URLSearchParams) {
  if (headers.get("rsc") === "1" || search.has("_rsc")) return false;
  const dest = headers.get("sec-fetch-dest");
  return dest === null || dest === "document";
}
