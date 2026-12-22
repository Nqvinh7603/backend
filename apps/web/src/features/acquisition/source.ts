// Nguồn của một lượt vào (02/12/2026, chủ dự án: "mục đích chính là tăng user cho web"): ?ref= do mình gắn vào link
// đăng ra ngoài (threads, fb, unikorn, vscode…) thắng; không có thì đoán từ trang dẫn tới (Referer); không có gì là direct.
// Kết quả là khoá ngắn [a-z0-9.-], khớp luật của API (acquisition.domain.Source). null = điều hướng trong site, bỏ qua.

export const SOURCE_COOKIE = "sr_src";
// Lần đầu một trình duyệt vào site: giữ 30 ngày, để đăng ký trong vòng đó vẫn tính về nguồn đầu tiên.
export const SOURCE_MAX_AGE = 30 * 24 * 60 * 60;

// Chỉ dấu hiệu cho beacon JS đếm lượt vào (sr_src là HttpOnly, proxy gắn cùng lúc). Không HttpOnly để client đọc được.
export const LAND_MARKER_COOKIE = "sr_land";
// Đủ thời gian tải trang; sau khi beacon gửi xong thì xóa cookie này (một lượt / trình duyệt / nguồn).
export const LAND_MARKER_MAX_AGE = 10 * 60;

// Link mời của thành viên (05/12/2026): ?ref=r-<mã 8 ký tự base32>. Nguồn ghi là "referral" (không lộ mã trong thống kê),
// còn mã thì giữ riêng trong cookie sr_rf (HttpOnly, 30 ngày) để API ghi người giới thiệu khi tài khoản mới được tạo.
export const REFERRAL_COOKIE = "sr_rf";
export const REFERRAL_MAX_AGE = 30 * 24 * 60 * 60;
export const REFERRAL_SOURCE = "referral";
const REFERRAL_CODE = /^r-([a-z2-7]{8})$/;

// Link trong email gửi cho thành viên (05/12/2026): ?ref=email-<loại>, ví dụ email-reengage. Người nhận thường đã đăng
// nhập và đã có sr_src, nên luật "lần đầu" không đếm họ. Lượt vào từ email vẫn được đếm vào nguồn đó, mỗi trình duyệt
// một lần mỗi ngày (cookie sr_ret), và không ghi đè nguồn đầu tiên trong sr_src.
export const RETURN_COOKIE = "sr_ret";
export const RETURN_MAX_AGE = 24 * 60 * 60;

/** Nguồn của link email gửi thành viên (email-reengage…), hoặc null nếu ref không phải loại đó. */
export function returnSource(ref: string | null | undefined): string | null {
  const value = cleanRef(ref);
  return value && /^email-[a-z0-9-]+$/.test(value) ? value : null;
}

/** Mã mời trong ?ref (r-abcd2345, không phân biệt hoa thường), hoặc null nếu ref không phải link mời. */
export function referralCode(ref: string | null | undefined): string | null {
  return REFERRAL_CODE.exec(ref?.trim().toLowerCase() ?? "")?.[1] ?? null;
}

const KNOWN: [RegExp, string][] = [
  [/(^|\.)google\./, "google"],
  [/(^|\.)bing\.com$/, "bing"],
  [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)coccoc\.com$/, "coccoc"],
  [/(^|\.)threads\.(net|com)$/, "threads"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, "fb"],
  [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)unikorn\.vn$/, "unikorn"],
  [/(^|\.)visualstudio\.com$/, "vscode"],
  [/(^|\.)jetbrains\.com$/, "jetbrains"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin"],
  [/(^|\.)viblo\.asia$/, "viblo"],
  [/(^|\.)zalo\.me$/, "zalo"],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, "chatgpt"],
  [/(^|\.)perplexity\.ai$/, "perplexity"],
];

const SAFE = /^[a-z0-9][a-z0-9.-]{0,39}$/;

export function cleanRef(ref: string | null | undefined): string | null {
  const value = ref?.trim().toLowerCase().replace(/[^a-z0-9.-]/g, "-").replace(/^-+/, "").slice(0, 40);
  return value && SAFE.test(value) ? value : null;
}

/**
 * ?ref của trang, hoặc ref nằm trong ?next= của trang đăng nhập. Link quà mở trong app Threads bị chuyển sang /login?next=…;
 * mở tiếp bằng trình duyệt khác thì chỉ còn địa chỉ đó, không có ?ref ở ngoài (22/12/2026: hai người từ Threads bị ghi "direct").
 */
export function refFromUrl(params: URLSearchParams): string | null {
  const own = params.get("ref");
  if (own) return own;
  const next = params.get("next");
  if (!next?.startsWith("/")) return null;
  const query = next.indexOf("?");
  return query < 0 ? null : new URLSearchParams(next.slice(query + 1).split("#")[0]).get("ref");
}

/** @param selfHosts hosts of this site (steelreed.com, www.…, backend.vinhnq.com…): a referer from them is internal. */
export function resolveSource(ref: string | null | undefined, referer: string | null | undefined, selfHosts: string[]): string | null {
  if (referralCode(ref)) return REFERRAL_SOURCE;
  const fromRef = cleanRef(ref);
  if (fromRef) return fromRef;
  if (!referer) return "direct";
  let host: string;
  try {
    host = new URL(referer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "direct";
  }
  if (selfHosts.some((self) => host === self.replace(/^www\./, ""))) return null;
  for (const [pattern, name] of KNOWN) if (pattern.test(host)) return name;
  return cleanRef(host);
}

// Bot, máy xem trước link (Threads/FB/Zalo dựng thẻ link), công cụ đo: không phải người, không đếm.
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|meta-externalagent|whatsapp|telegram|zalo|headless|lighthouse|curl|wget|python|python-requests|java\/|okhttp|go-http|node-fetch|axios|monitor/i;

export function isHumanNavigation(headers: Headers): boolean {
  const ua = headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return false;
  if (headers.get("purpose") === "prefetch" || headers.get("sec-purpose")?.includes("prefetch") || headers.get("next-router-prefetch")) return false;
  if (headers.get("rsc")) return false;
  const dest = headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  return (headers.get("accept") ?? "").includes("text/html");
}
