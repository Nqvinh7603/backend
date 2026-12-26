import { createHash } from "node:crypto";

// Proxy hỏi Spring Boot "cookie SESSION này còn là một phiên hợp lệ không?" trước khi trả trang cần đăng nhập.
// Cookie chỉ có mặt là chưa đủ: ai cũng tự đặt được SESSION=x.
//   valid        204: phiên của một người dùng đang hoạt động
//   invalid      401/403: không có phiên, phiên hết hạn hoặc tài khoản bị khoá → đi đăng nhập
//   unavailable  API không trả lời kịp hoặc lỗi 5xx → không trả nội dung (fail closed), hiện trang báo lỗi
export type SessionState = "valid" | "invalid" | "unavailable";
// Hạng của phiên hợp lệ (API tính ở server, xem features/access/pro-gate.ts): MEMBER hay PRO; bypass = quản trị có quyền xem hết.
export type Tier = "MEMBER" | "PRO";
// reviewPr: phiên này mở được "Review PR do AI viết" (API quyết theo một công tắc, features/review-pr/gate.ts); chỉ có mặt khi true.
// levelTest: phiên này mở được "Kiểm tra trình độ" khi chưa ra mắt (features/level-test/gate.ts); chỉ có mặt khi true.
// incidentLabs: cùng kiểu, cho "Sự cố production" (features/incident-labs/gate.ts).
// notebook: cùng kiểu, cho Sổ tay (features/notebook/gate.ts). course: cho Khoá học (features/course/gate.ts). petGarden: cho Vườn linh thú (features/pet/gate.ts). Mọi cờ đặt ở /admin/access (bảng feature_flag).
// onboarding: tài khoản mới chưa qua bước làm quen bắt buộc (API, 09/12/2026); chỉ có mặt khi true.
// maxQuestions: đọc được câu chỉ có ở Pro Max (access max): Max, quản trị, hay người mua Pro trước 22/12/2026 đang có Pro (API
// MaxQuestions, 21/12/2026); chỉ có mặt khi true. Thiếu (API cũ) thì coi như không: câu max bị khoá.
export type SessionInfo = { state: SessionState; tier?: Tier; bypass?: boolean; reviewPr?: boolean; levelTest?: boolean; incidentLabs?: boolean; notebook?: boolean; course?: boolean; petGarden?: boolean; onboarding?: boolean; maxQuestions?: boolean };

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
  const cache = new Map<string, { info: SessionInfo; expiresAt: number }>();
  const inFlight = new Map<string, Promise<SessionInfo>>();

  async function ask(sessionId: string): Promise<SessionInfo> {
    try {
      const response = await doFetch(`${origin}/api/auth/session`, {
        headers: { Cookie: `SESSION=${sessionId}`, Accept: "application/json" },
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
      // 200 {tier, bypass}; 204 (API cũ) = thành viên thường. Thân lạ cũng chỉ là MEMBER: không bao giờ đoán lên PRO.
      if (response.status === 204) return { state: "valid", tier: "MEMBER", bypass: false };
      if (response.status === 200) {
        const body = (await response.json().catch(() => null)) as { tier?: unknown; bypass?: unknown; reviewPr?: unknown; levelTest?: unknown; incidentLabs?: unknown; notebook?: unknown; course?: unknown; petGarden?: unknown; onboarding?: unknown; maxQuestions?: unknown } | null;
        return { state: "valid", tier: body?.tier === "PRO" ? "PRO" : "MEMBER", bypass: body?.bypass === true, ...(body?.reviewPr === true ? { reviewPr: true } : {}), ...(body?.levelTest === true ? { levelTest: true } : {}), ...(body?.incidentLabs === true ? { incidentLabs: true } : {}), ...(body?.notebook === true ? { notebook: true } : {}), ...(body?.course === true ? { course: true } : {}), ...(body?.petGarden === true ? { petGarden: true } : {}), ...(body?.onboarding === true ? { onboarding: true } : {}), ...(body?.maxQuestions === true ? { maxQuestions: true } : {}) };
      }
      if (response.status === 401 || response.status === 403) return { state: "invalid" };
      return { state: "unavailable" };
    } catch {
      return { state: "unavailable" };
    }
  }

  function remember(key: string, info: SessionInfo) {
    // Lỗi tạm thời không nhớ: lần sau hỏi lại ngay.
    if (info.state === "unavailable") return;
    cache.delete(key);
    cache.set(key, { info, expiresAt: now() + ttlMs });
    while (cache.size > maxEntries) cache.delete(cache.keys().next().value!);
  }

  async function info(sessionId: string | undefined): Promise<SessionInfo> {
    if (!sessionId) return { state: "invalid" };
    const key = createHash("sha256").update(sessionId).digest("base64url");
    const hit = cache.get(key);
    if (hit && hit.expiresAt > now()) return hit.info;
    if (hit) cache.delete(key);
    const pending = inFlight.get(key);
    if (pending) return pending;
    const promise = ask(sessionId).then((result) => {
      remember(key, result);
      inFlight.delete(key);
      return result;
    });
    inFlight.set(key, promise);
    return promise;
  }

  // check(id) → trạng thái (như trước); check.info(id) → kèm hạng, dùng chung bộ nhớ đệm.
  const check = async (sessionId: string | undefined): Promise<SessionState> => (await info(sessionId)).state;
  return Object.assign(check, { info });
}
