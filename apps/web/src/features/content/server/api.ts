import type { OverrideRow } from "../status";

// Gọi API phía server (không qua trình duyệt): bản đồ trạng thái và đẩy danh mục Markdown, xác thực bằng CONTENT_TOKEN
// (chung với Spring Boot). Lúc dev cả hai bên mặc định "local-content-token"; production thiếu biến thì tắt hẳn
// (mọi trang theo frontmatter), không đoán một khoá yếu.
export function contentApi() {
  const token = process.env.CONTENT_TOKEN || (process.env.NODE_ENV === "production" ? "" : "local-content-token");
  return { origin: process.env.API_ORIGIN ?? "http://localhost:8080", token };
}

export type Snapshot = { version: string; catalogHash?: string | null; items: OverrideRow[] };
export type SnapshotResult = { kind: "fresh"; snapshot: Snapshot; etag?: string } | { kind: "unchanged" } | { kind: "failed" };

export async function fetchSnapshot({ etag, timeoutMs = 1_500, fetch: doFetch = fetch }: { etag?: string; timeoutMs?: number; fetch?: typeof fetch } = {}): Promise<SnapshotResult> {
  const { origin, token } = contentApi();
  if (!token) return { kind: "failed" };
  try {
    const response = await doFetch(`${origin}/api/internal/content/status`, {
      headers: { "X-Content-Token": token, Accept: "application/json", ...(etag ? { "If-None-Match": etag } : {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 304) return { kind: "unchanged" };
    if (!response.ok) return { kind: "failed" };
    return { kind: "fresh", snapshot: (await response.json()) as Snapshot, etag: response.headers.get("etag") ?? undefined };
  } catch {
    return { kind: "failed" };
  }
}

export async function pushCatalog(hash: string, items: unknown[]): Promise<boolean> {
  const { origin, token } = contentApi();
  if (!token) return false;
  try {
    const response = await fetch(`${origin}/api/internal/content/catalog`, {
      method: "PUT",
      headers: { "X-Content-Token": token, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ hash, items }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}
