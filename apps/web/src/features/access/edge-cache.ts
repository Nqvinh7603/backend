import { SOURCE_COOKIE } from "@/features/acquisition/source";
import { SESSION_COOKIE } from "./gate";
import { IMPERSONATION_COOKIE } from "./impersonation";
import { VIEW_AS_COOKIE } from "./view-as";

// Cache ở Cloudflare (06/12/2026): luật Cache Rule "steelreed-html-guest" chỉ cho CDN giữ HTML / RSC của khách, và chỉ khi
// máy chủ tự cho phép (Cache-Control có s-maxage, không private / no-store). Máy chủ là nơi quyết định trang nào dùng chung
// được: trang tĩnh của Next (giống nhau cho mọi người) có s-maxage; trang đổi theo phiên (bài Pro, câu hỏi, xem trước,
// phần thành viên) thì proxy.ts đặt private, no-store. Luật ở Cloudflare chỉ là lớp chặn thứ hai:
//   - có cookie phiên / xem với vai trò / đăng nhập hộ → không bao giờ dùng cache (người đăng nhập luôn tới máy chủ);
//   - chưa có sr_src (lượt vào đầu tiên) hoặc có ?ref= → tới máy chủ, để proxy ghi nguồn / mã mời (features/acquisition);
//   - RSC: header rsc và tham số _rsc phải đi cùng nhau (Next kiểm _rsc là mã băm của header, sai thì 307), để không ai
//     làm bẩn cache bằng HTML dưới khoá của RSC hay ngược lại.
// Lượt trúng cache không qua proxy: hạn mức 120 trang / 10 phút của khách và đếm "challenge_viewed" không thấy lượt đó.
// Chấp nhận được: chỉ trang công khai, giống nhau cho mọi khách, mới trúng cache.

/** Cookie mà có thì CDN không bao giờ trả bản cache. */
export const BYPASS_COOKIES = [SESSION_COOKIE, VIEW_AS_COOKIE, IMPERSONATION_COOKIE] as const;

// cookie: header Cookie thô; query: phần sau "?" (không có dấu ?). So khớp kiểu "contains" như ở Cloudflare.
export type EdgeRequest = { method: string; path: string; query: string; cookie: string; rscHeader: string | null };

// Bản thuần của biểu thức ở Cloudflare (EDGE_CACHE_EXPRESSION), để test được và để hai bên không lệch nhau.
export function isEdgeCacheEligible(request: EdgeRequest): boolean {
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (request.path.startsWith("/api/") || request.path.startsWith("/internal/")) return false;
  if (BYPASS_COOKIES.some((name) => request.cookie.includes(`${name}=`))) return false;
  if (!request.cookie.includes(`${SOURCE_COOKIE}=`)) return false;
  if (request.query.includes("ref=")) return false;
  const hasRscParam = request.query.includes("_rsc=");
  return hasRscParam ? request.rscHeader === "1" : request.rscHeader === null;
}

// Biểu thức Cloudflare Rules tương ứng (dán vào Cache Rule, "Eligible for cache", Edge TTL "dùng Cache-Control của máy
// chủ, không có thì không cache"). Không có ở đây: cookie sr_rf / sr_ret chỉ đặt kèm ?ref=, đã bị chặn theo query.
export const EDGE_CACHE_EXPRESSION = [
  `http.host eq "steelreed.com"`,
  `http.request.method in {"GET" "HEAD"}`,
  `not starts_with(http.request.uri.path, "/api/")`,
  `not starts_with(http.request.uri.path, "/internal/")`,
  ...BYPASS_COOKIES.map((name) => `not http.cookie contains "${name}="`),
  `http.cookie contains "${SOURCE_COOKIE}="`,
  `not http.request.uri.query contains "ref="`,
  `((http.request.uri.query contains "_rsc=" and any(http.request.headers["rsc"][*] eq "1")) or (not http.request.uri.query contains "_rsc=" and not any(http.request.headers.names[*] eq "rsc")))`,
].join(" and ");

// JSON tĩnh cho trình duyệt (/search/pages|questions|library/: bảng tìm, Thư viện, dải Học tiếp). Next mặc định gửi
// s-maxage 30 ngày cho route tĩnh; CDN giữ lâu vậy thì bài vừa ẩn / đổi Pro vẫn còn trong danh sách. Giữ ngắn như HTML.
export const DATA_CACHE_CONTROL = "public, max-age=0, s-maxage=300, stale-while-revalidate=3300";

/** path đã chuẩn hoá (normalizeGatePath: không /en, không đuôi file). */
export function isSharedDataPath(path: string): boolean {
  return path.startsWith("/search/");
}

// Response vừa đặt cookie (nguồn, mã mời, lượt từ email): không bao giờ để CDN giữ, kể cả khi trang vốn tĩnh.
export function withPrivateCookies(headers: Headers): void {
  if (headers.has("set-cookie")) headers.set("Cache-Control", "private, no-store");
}
