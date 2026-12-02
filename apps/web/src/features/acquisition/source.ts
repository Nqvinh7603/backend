// Nguồn của một lượt vào (02/12/2026, chủ dự án: "mục đích chính là tăng user cho web"): ?ref= do mình gắn vào link
// đăng ra ngoài (threads, fb, unikorn, vscode…) thắng; không có thì đoán từ trang dẫn tới (Referer); không có gì là direct.
// Kết quả là khoá ngắn [a-z0-9.-], khớp luật của API (acquisition.domain.Source). null = điều hướng trong site, bỏ qua.

export const SOURCE_COOKIE = "sr_src";
// Lần đầu một trình duyệt vào site: giữ 30 ngày, để đăng ký trong vòng đó vẫn tính về nguồn đầu tiên.
export const SOURCE_MAX_AGE = 30 * 24 * 60 * 60;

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

/** @param selfHosts hosts of this site (steelreed.com, www.…, backend.vinhnq.com…): a referer from them is internal. */
export function resolveSource(ref: string | null | undefined, referer: string | null | undefined, selfHosts: string[]): string | null {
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
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|meta-externalagent|whatsapp|telegram|zalo|headless|lighthouse|curl|wget|python|java\/|go-http|node-fetch|axios|monitor/i;

export function isHumanNavigation(headers: Headers): boolean {
  const ua = headers.get("user-agent") ?? "";
  if (!ua || BOT.test(ua)) return false;
  if (headers.get("purpose") === "prefetch" || headers.get("sec-purpose")?.includes("prefetch") || headers.get("next-router-prefetch")) return false;
  if (headers.get("rsc")) return false;
  const dest = headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  return (headers.get("accept") ?? "").includes("text/html");
}
