import { NextResponse, type NextRequest } from "next/server";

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
    const url = request.nextUrl.clone();
    url.pathname = `${pathname}/`;
    return NextResponse.redirect(url, 308);
  }
  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();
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
