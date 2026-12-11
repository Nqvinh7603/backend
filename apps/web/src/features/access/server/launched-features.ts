// Tính năng đã ra mắt (GET /api/features/launched), cho khách đi qua proxy: khách không có phiên nên không có cờ từ
// /api/auth/session. API chỉ liệt kê cờ đã ra mắt (Mọi người / Thành viên), không bao giờ nêu tên tính năng chưa ra mắt.
// Nhớ một phút mỗi tiến trình (như level-test/server/launch.ts); API lỗi thì trả null (proxy trả 503 thay vì đoán), không nhớ.
import type { FeatureLaunch } from "@/features/access/feature-gate";

export type LaunchedFeatures = { everyone: string[]; members: string[] };

export function createLaunchedFeatures({ origin, fetch: doFetch = fetch, now = Date.now, ttlMs = 60_000, timeoutMs = 1_500 }: { origin: string; fetch?: typeof fetch; now?: () => number; ttlMs?: number; timeoutMs?: number }) {
  let cached: { value: LaunchedFeatures; expiresAt: number } | null = null;
  return async function launched(): Promise<LaunchedFeatures | null> {
    if (cached && cached.expiresAt > now()) return cached.value;
    try {
      const response = await doFetch(`${origin}/api/features/launched`, { headers: { Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) return null;
      const body = (await response.json().catch(() => null)) as { everyone?: unknown; members?: unknown } | null;
      if (!body || !Array.isArray(body.everyone) || !Array.isArray(body.members)) return null;
      const value = { everyone: body.everyone.filter((key) => typeof key === "string"), members: body.members.filter((key) => typeof key === "string") };
      cached = { value, expiresAt: now() + ttlMs };
      return value;
    } catch {
      return null;
    }
  };
}

// Cờ theo tên phía client (notebook, reviewPr, incidentLabs): null = không hỏi được API.
export function launchOf(launched: LaunchedFeatures | null, key: string): FeatureLaunch | null {
  if (!launched) return null;
  if (launched.everyone.includes(key)) return "everyone";
  return launched.members.includes(key) ? "members" : "closed";
}
