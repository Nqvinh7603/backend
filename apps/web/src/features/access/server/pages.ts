// Trang lỗi nhỏ do proxy trả thẳng (không qua React): 404 cho mục đang ẩn, 429 khi khách mở quá nhiều trang, 503 khi không kiểm được phiên.
// Cùng màu và góc bo với site (DESIGN.md), tự đổi sáng / tối theo hệ điều hành.
type Locale = "vi" | "en";

const copy = {
  // Bài / câu hỏi đang ẩn (features/content): trả như trang không tồn tại, không nói là đang ẩn.
  404: {
    vi: { title: "Không tìm thấy trang", body: "Trang này không có hoặc đã được gỡ. Xem các bài khác trong Thư viện.", action: "Mở Thư viện", href: "/posts/" },
    en: { title: "Page not found", body: "This page does not exist or has been taken down. Browse the other posts in the library.", action: "Open the library", href: "/en/posts/" },
  },
  429: {
    vi: { title: "Bạn đang mở trang hơi nhanh", body: "Để giữ site nhẹ cho mọi người, khách chưa đăng nhập mở được một số trang nhất định trong 10 phút. Thử lại sau ít phút, hoặc đăng nhập để đọc không giới hạn.", action: "Đăng nhập", href: "/login/" },
    en: { title: "You are opening pages a little fast", body: "To keep the site fast for everyone, guests can open a limited number of pages every 10 minutes. Try again in a few minutes, or sign in to read without limits.", action: "Sign in", href: "/en/login/" },
  },
  503: {
    vi: { title: "Chưa mở được trang này", body: "Hệ thống đăng nhập đang bận nên chưa kiểm được phiên của bạn. Tải lại trang sau ít giây.", action: "Về trang chủ", href: "/" },
    en: { title: "This page could not be opened", body: "The sign-in service is busy, so your session could not be checked. Reload the page in a few seconds.", action: "Back to home", href: "/en/" },
  },
} as const;

const style = `:root{--bg:#f7f9fd;--fg:#101b37;--muted:#586681;--card:#fff;--border:#e0e7f3;--primary:#1d4ed8;--on-primary:#fff}
@media (prefers-color-scheme:dark){:root{--bg:#0b0f19;--fg:#e6eaf3;--muted:#94a3b8;--card:#10151f;--border:#222b3d;--primary:#60a5fa;--on-primary:#0b0f19}}
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.75 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px 16px}
main{max-width:28rem;border:1px solid var(--border);border-radius:24px;background:var(--card);padding:32px 28px}.code{font:13px/1 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}h1{margin:12px 0 8px;font-size:24px;line-height:32px;font-weight:700;letter-spacing:-.015em}
p{margin:0;color:var(--muted)}a{display:inline-flex;align-items:center;height:40px;margin-top:24px;padding:0 18px;border-radius:10px;background:var(--primary);color:var(--on-primary);text-decoration:none;font-weight:600;font-size:15px}`;

export function errorPage(status: 404 | 429 | 503, locale: Locale, headers: Record<string, string> = {}) {
  const text = copy[status][locale];
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${text.title}</title><style>${style}</style></head><body><main><p class="code">${status}</p><h1>${text.title}</h1><p>${text.body}</p><a href="${text.href}">${text.action}</a></main></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow", ...headers },
  });
}

// Pro đã mở đủ số câu pro (bí kíp) khác nhau của hôm nay (API đếm, hạn mức PRO_DAILY_LIMIT): báo nhẹ nhàng, mở lại sau nửa đêm giờ Việt Nam.
const limitCopy = {
  vi: { title: "Hôm nay bạn đã đọc đủ số câu", body: "Mỗi tài khoản Pro mở được một số câu chuyên sâu khác nhau mỗi ngày, để bí kíp không bị chép hàng loạt. Những câu đã mở hôm nay vẫn đọc lại được. Lượt mới mở lại lúc", fallback: "0 giờ (giờ Việt Nam)", action: "Về mục Phỏng vấn", href: "/interview/" },
  en: { title: "You have read today's quota", body: "Each Pro account can open a set number of different in-depth questions per day, so the playbook cannot be copied wholesale. Questions you already opened today stay readable. New views open at", fallback: "midnight (Vietnam time)", action: "Back to Interview", href: "/en/interview/" },
} as const;

export function limitPage(locale: Locale, resetAt?: string) {
  const text = limitCopy[locale];
  const reset = resetAt && !Number.isNaN(Date.parse(resetAt)) ? new Date(resetAt) : null;
  const when = reset ? `${new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }).format(reset)} (${locale === "vi" ? "giờ Việt Nam" : "Vietnam time"})` : text.fallback;
  const retryAfter = reset ? Math.max(60, Math.ceil((reset.getTime() - Date.now()) / 1000)) : 3600;
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${text.title}</title><style>${style}</style></head><body><main><p class="code">Pro</p><h1>${text.title}</h1><p>${text.body} <strong>${when}</strong>.</p><a href="${text.href}">${text.action}</a></main></body></html>`;
  return new Response(html, {
    status: 429,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Retry-After": String(retryAfter) },
  });
}
