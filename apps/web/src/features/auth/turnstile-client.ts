// Phần không phải React của Turnstile: hỏi API site key (một lần mỗi trang) và tải script Cloudflare (một lần, render explicit).

export const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

// Trùng TurnstileAction ở API (apps/api …/turnstile/domain/TurnstileAction.java): server so action trả về với form.
export type TurnstileAction = "login" | "signup" | "forgot_password" | "resend_verification";

type RenderOptions = Record<string, unknown> & { sitekey: string; action: TurnstileAction };
export type TurnstileApi = { render(element: HTMLElement, options: RenderOptions): string; reset(widgetId: string): void; remove(widgetId: string): void };

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Mã lỗi Turnstile của API (ProblemDetail.error) → loại thông báo; null nếu không phải lỗi Turnstile.
export function turnstileProblem(code: string | undefined): "failed" | "unavailable" | null {
  if (code === "turnstile_required" || code === "turnstile_failed") return "failed";
  if (code === "turnstile_unavailable") return "unavailable";
  return null;
}

let siteKeyRequest: Promise<string | null> | null = null;

// null = tắt (API chưa có đủ khoá) hoặc không hỏi được API; khi đó form gửi không kèm token như trước.
// Lỗi mạng không được nhớ: lần mở form sau hỏi lại.
export function turnstileSiteKey(fetcher: typeof fetch = fetch): Promise<string | null> {
  siteKeyRequest ??= fetcher("/api/auth/turnstile", { headers: { Accept: "application/json" }, credentials: "same-origin" })
    .then(async (response) => {
      if (!response.ok) throw new Error(String(response.status));
      const body = (await response.json()) as { siteKey?: unknown };
      return typeof body.siteKey === "string" && body.siteKey ? body.siteKey : null;
    })
    .catch(() => {
      siteKeyRequest = null;
      return null;
    });
  return siteKeyRequest;
}

let scriptLoad: Promise<TurnstileApi> | null = null;

export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptLoad ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile missing")));
    script.onerror = () => {
      // Bị chặn (trình chặn quảng cáo, mạng): gỡ thẻ để nút Thử lại tải lại từ đầu.
      script.remove();
      scriptLoad = null;
      reject(new Error("turnstile script failed to load"));
    };
    document.head.appendChild(script);
  });
  return scriptLoad;
}

// Chỉ cho test: quên site key đã hỏi.
export function forgetTurnstileSiteKey() {
  siteKeyRequest = null;
}
