import { NextResponse, type NextRequest } from "next/server";
import { AUTH_PREFIXES, hasFileSuffix, isGatedRequest, NEXT_COOKIE, normalizeGatePath, safeNext, SESSION_COOKIE } from "@/features/access/gate";
import { errorPage } from "@/features/access/server/pages";
import { clientIp, createSlidingWindow } from "@/features/access/server/rate-limit";
import { createSessionChecker } from "@/features/access/server/session-check";
import { contentApi, fetchSnapshot } from "@/features/content/server/api";
import { contentTarget, createPreviewAccess } from "@/features/content/server/preview-access";
import { sourceItems } from "@/features/content/server/source";
import { createContentWatcher } from "@/features/content/server/watch";
import { mayBeLegacyInterviewPath, resolveLegacyInterviewPath } from "@/features/interview/legacy-redirects";

// Proxy chạy trong tiến trình Node của Next (một container), nên hai bộ nhớ dưới đây sống suốt đời server.
const checkSession = createSessionChecker({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
const guestViews = createSlidingWindow({ limit: Number(process.env.GUEST_PAGE_LIMIT ?? 120), windowMs: 10 * 60_000 });
const canPreview = createPreviewAccess({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
// Trạng thái bài / câu hỏi (features/content): mỗi tiến trình tự theo dõi version ở API và tự làm mới cache của mình.
const selfOrigin = process.env.SELF_ORIGIN ?? `http://127.0.0.1:${process.env.PORT ?? "3000"}`;
const contentWatcher = createContentWatcher({
  fetchSnapshot: (etag) => fetchSnapshot({ etag, timeoutMs: 800 }),
  source: sourceItems,
  revalidate: async (catalogHash) => {
    const response = await fetch(`${selfOrigin}/internal/content-status/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Content-Token": contentApi().token },
      body: JSON.stringify({ catalogHash }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    return response.ok ? ((await response.json()) as { catalogHash?: string }) : null;
  },
});

// Trang cần đăng nhập: không cho máy tìm kiếm lập chỉ mục, không cho CDN hay trình duyệt dùng chung bản lưu.
const MEMBER_HEADERS = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" };

// URL giữ như site cũ: tiếng Việt ở gốc (/posts/x), tiếng Anh dưới /en (/en/posts/x).
// Route thật nằm dưới app/[lang], nên đường dẫn không có /en được viết lại ngầm sang /vi.
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isEnglish = pathname === "/en" || pathname.startsWith("/en/");
  const locale = isEnglish ? "en" : "vi";
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value;
  // Route làm mới trạng thái nội dung: chỉ chính tiến trình này gọi (kèm token), không tính lượt khách, không theo dõi.
  if (pathname === "/internal/content-status/") return NextResponse.rewrite(new URL("/vi/internal/content-status/", request.url));

  // Bài / câu hỏi đang ẩn (hay chưa tới giờ đăng): 404 cho mọi người trừ người có content.manage (xem trước, không cache).
  // Chỉ cho thành viên: đi qua cổng đăng nhập như mục Phỏng vấn. Mọi biến thể URL (.rsc, %xx, /vi, hoa thường) đều chuẩn hoá trước.
  const normalized = normalizeGatePath(pathname);
  const target = pathname.startsWith("/_next/") ? null : contentTarget(normalized);
  const content = target ? await contentWatcher.resolve(target.type, target.slug, locale) : null;
  if (!target && !pathname.startsWith("/_next/") && !hasFileSuffix(pathname)) void contentWatcher.touch();
  let isPreview = false;
  if (content?.status === "hidden") {
    if (hasFileSuffix(pathname) || !(await canPreview(sessionId))) return errorPage(404, locale, MEMBER_HEADERS);
    isPreview = true;
  }
  const isGated = isGatedRequest(pathname) || content?.status === "members";

  // Đuôi file của Next (/roadmap.rsc, /book/x.prefetch.rsc, .segments/…, .html, .txt, .json) trên route cần đăng nhập:
  // trình duyệt không bao giờ gọi kiểu này (RSC đi qua ?_rsc= trên URL trang), nên chặn hẳn thay vì đoán.
  if (isGated && hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
  if (pathname.startsWith("/_next/") || hasFileSuffix(pathname)) return NextResponse.next();

  // URL phỏng vấn cũ (ba tầng khu vực/bài/câu trước khi tách bộ câu hỏi, chủ đề đã tách): 301 sang URL mới trước cổng
  // đăng nhập, để khách cũng tới đúng địa chỉ mới (rồi mới bị mời đăng nhập như thường).
  if (mayBeLegacyInterviewPath(pathname)) {
    const target = await resolveLegacyInterviewPath(pathname);
    if (target) return NextResponse.redirect(new URL(`${target}${request.nextUrl.search}`, request.url), 301);
  }

  // Spring Boot trả lỗi đăng nhập về /?login=<mã>; hiện lỗi đó ở trang đăng nhập (trừ login=verified: đã vào được).
  const loginCode = request.nextUrl.searchParams.get("login");
  if (loginCode && loginCode !== "verified" && (pathname === "/" || pathname === "/en/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/login/" : "/en/login/";
    url.search = `?error=${encodeURIComponent(loginCode)}`;
    return NextResponse.redirect(url, 303);
  }

  // Phần học và luyện cần một phiên thật: hỏi API (có nhớ vài giây) trước khi trả HTML hay RSC.
  if (isGated) {
    const state = await checkSession(sessionId);
    if (state === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (state === "invalid") {
      const url = request.nextUrl.clone();
      url.pathname = isEnglish ? "/en/login/" : "/login/";
      url.search = `?next=${encodeURIComponent(pathname.endsWith("/") ? pathname : `${pathname}/`)}`;
      return NextResponse.redirect(url, { status: 307, headers: MEMBER_HEADERS });
    }
  } else {
    const limited = await limitGuest(request, sessionId, locale);
    if (limited) return limited;
  }

  if (!pathname.endsWith("/")) {
    // Dựng URL bằng chuỗi: nextUrl.clone() theo cấu hình trailingSlash lại bỏ dấu / cuối, sinh vòng chuyển hướng.
    return NextResponse.redirect(new URL(`${pathname}/${request.nextUrl.search}`, request.url), 308);
  }
  // Vừa đăng nhập xong (Spring Boot đưa về trang chủ): quay lại trang người dùng định mở.
  const next = safeNext(request.cookies.get(NEXT_COOKIE)?.value);
  const path = isEnglish ? pathname.slice(3) || "/" : pathname;
  if (sessionId && next && path === "/") {
    const response = NextResponse.redirect(new URL(next, request.url), 303);
    response.cookies.delete(NEXT_COOKIE);
    return response;
  }
  if (pathname === "/vi" || pathname.startsWith("/vi/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const url = request.nextUrl.clone();
  url.pathname = `/vi${pathname}`;
  const response = isEnglish ? NextResponse.next() : NextResponse.rewrite(url);
  if (isGated || isPreview) for (const [name, value] of Object.entries(MEMBER_HEADERS)) response.headers.set(name, value);
  return response;
}

// Khách: mỗi IP 120 lượt xem trang / 10 phút. Request do trình duyệt tự gọi bằng fetch (prefetch, chuyển trang phía client:
// Sec-Fetch-Dest: empty) chỉ tính 1/5 lượt. Có cookie phiên thì chỉ khi vượt hạn mức mới hỏi API, để người đăng nhập
// không chậm thêm và cookie giả không lách được giới hạn.
async function limitGuest(request: NextRequest, sessionId: string | undefined, locale: "vi" | "en") {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  // Màn xác thực không tính: trang 429 mời đăng nhập, nên lối đăng nhập phải luôn mở.
  if (AUTH_PREFIXES.some((prefix) => normalizeGatePath(request.nextUrl.pathname).startsWith(prefix))) return null;
  const weight = request.headers.get("sec-fetch-dest") === "empty" ? 0.2 : 1;
  const decision = guestViews.hit(clientIp(request.headers), weight);
  if (decision.allowed) return null;
  if (sessionId && (await checkSession(sessionId)) === "valid") return null;
  return errorPage(429, locale, { "Retry-After": String(decision.retryAfterSeconds) });
}

export const config = {
  // Bỏ qua API (Spring Boot), file build của Next và ảnh trong public/. Mọi URL khác (kể cả .rsc, .html, .txt) đi qua đây.
  matcher: ["/((?!api(?:/|$)|_next/static/|_next/image|icons/|covers/|about/avatar\\.webp$|favicon\\.svg$|manifest\\.webmanifest$).*)"],
};
