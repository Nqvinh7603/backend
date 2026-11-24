import { NextResponse, type NextRequest } from "next/server";
import { isGated, NEXT_COOKIE, safeNext, SESSION_COOKIE } from "@/features/access/gate";

// URL giữ như site cũ: tiếng Việt ở gốc (/posts/x), tiếng Anh dưới /en (/en/posts/x).
// Route thật nằm dưới app/[lang], nên đường dẫn không có /en được viết lại ngầm sang /vi.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // Spring Boot trả lỗi đăng nhập về /?login=<mã>; hiện lỗi đó ở trang đăng nhập (trừ login=verified: đã vào được).
  const loginCode = request.nextUrl.searchParams.get("login");
  if (loginCode && loginCode !== "verified" && (pathname === "/" || pathname === "/en/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/login/" : "/en/login/";
    url.search = `?error=${encodeURIComponent(loginCode)}`;
    return NextResponse.redirect(url, 303);
  }
  if (!pathname.endsWith("/")) {
    // Dựng URL bằng chuỗi: nextUrl.clone() theo cấu hình trailingSlash lại bỏ dấu / cuối, sinh vòng chuyển hướng.
    return NextResponse.redirect(new URL(`${pathname}/${request.nextUrl.search}`, request.url), 308);
  }
  const isEnglish = pathname === "/en" || pathname.startsWith("/en/");
  const path = isEnglish ? pathname.slice(3) || "/" : pathname;
  const isSignedIn = request.cookies.has(SESSION_COOKIE);
  // Vừa đăng nhập xong (Spring Boot đưa về trang chủ): quay lại trang người dùng định mở.
  const next = safeNext(request.cookies.get(NEXT_COOKIE)?.value);
  if (isSignedIn && next && path === "/") {
    const response = NextResponse.redirect(new URL(next, request.url), 303);
    response.cookies.delete(NEXT_COOKIE);
    return response;
  }
  // Phần học và luyện cần đăng nhập: chặn trước khi trả HTML, đưa sang trang đăng nhập kèm trang định mở.
  if (!isSignedIn && isGated(path)) {
    const url = request.nextUrl.clone();
    url.pathname = isEnglish ? "/en/login/" : "/login/";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url, 307);
  }
  if (isEnglish) return NextResponse.next();
  if (pathname === "/vi" || pathname.startsWith("/vi/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const url = request.nextUrl.clone();
  url.pathname = `/vi${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Bỏ qua API (Spring Boot), file tĩnh của Next và file trong public/.
  matcher: ["/((?!api|_next|icons|favicon\\.svg|manifest\\.webmanifest|robots\\.txt|.*\\.[a-z0-9]+$).*)"],
};
