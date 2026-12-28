import path from "node:path";
import type { NextConfig } from "next";
import { LEGACY_ROADMAP_REDIRECTS } from "./src/features/roadmap/redirects";

// Gốc repo: bài viết (src/content/posts) và dữ liệu dùng chung (src/data, src/lib/i18n.ts) nằm ở đó,
// dùng chung với site Astro cũ cho tới lúc chuyển hẳn.
const repoRoot = path.join(__dirname, "../..");
// Spring Boot chạy cùng máy; trình duyệt chỉ thấy một origin, /api/* được chuyển tiếp sang đây.
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  // Không quảng cáo framework/phiên bản qua X-Powered-By.
  poweredByHeader: false,
  // URL trang có dấu / ở cuối, giống site cũ. Next không tự chuyển hướng (sẽ đụng cả /api/*);
  // proxy.ts thêm dấu / cho trang, /api giữ nguyên cho Spring Boot.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  outputFileTracingRoot: repoRoot,
  // CI (platform.yml): job PR đã chạy `npm run typecheck` (next typegen + tsc) ngay trước, nên next build bỏ lần kiểm thứ hai
  // (~20 s). Build trên main không chạy typecheck riêng nên vẫn kiểm ở đây.
  typescript: { ignoreBuildErrors: process.env.NEXT_SKIP_TYPECHECK === "1" },
  // Số worker dựng trang tĩnh. Mặc định Next lấy số CPU - 1 = 1 worker trên máy build 2 vCPU; job web không còn chạy song
  // song với job api nên CI đặt NEXT_BUILD_CPUS=2. Không đặt thì giữ mặc định.
  ...(process.env.NEXT_BUILD_CPUS ? { experimental: { cpus: Number(process.env.NEXT_BUILD_CPUS) } } : {}),
  // Ảnh chia sẻ (/card/…) đọc font Inter từ node_modules lúc chạy; đường đọc có turbopackIgnore nên Next không tự đưa vào bản
  // standalone. Thiếu thì mọi ảnh og lỗi ENOENT (sự cố 02/12/2026): khai báo tường minh đúng các file cần.
  outputFileTracingIncludes: {
    "/card/**": ["./node_modules/@fontsource/inter/files/inter-{latin,latin-ext,vietnamese}-{400,700}-normal.woff"],
  },
  turbopack: {
    root: repoRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Ảnh bìa và ảnh chia sẻ (og:image) là file tĩnh dựng lúc build. Mặc định Next gửi max-age=0 nên Cloudflare hỏi lại máy
  // chủ mỗi lần; Threads/Facebook lấy ảnh đúng lúc đang deploy thì nhận lỗi và nhớ luôn ảnh hỏng "?" (05/12/2026).
  // Cho CDN giữ lâu và trả bản cũ khi máy chủ lỗi.
  async headers() {
    return [
      // Mọi route: chống nhúng iframe (clickjacking), chống đoán kiểu nội dung, gọn Referer, tắt camera/mic/vị trí (không trang
      // nào dùng; "Tập nói, bấm giờ" chỉ là đồng hồ). CSP chỉ có frame-ancestors: CSP đầy đủ sẽ chặn script inline của Next.
      // Header tĩnh, không Vary / Set-Cookie: khoá cache ở Cloudflare và ISR giữ nguyên.
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/covers/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400, stale-if-error=604800" }],
      },
      // Sơ đồ Mermaid vẽ sẵn: tên file là mã băm của nội dung (features/posts/diagram-key.ts), đổi nội dung là đổi URL.
      { source: "/diagrams/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Icon, ảnh chia sẻ chung, logo: đổi rất hiếm (favicon có ?v= khi đổi), cho trình duyệt giữ một ngày, CDN một tuần.
      ...["/icons/:path*", "/og/:path*", "/brand/:path*", "/favicon.svg", "/favicon.ico", "/apple-touch-icon.png"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" }],
      })),
    ];
  },
  // Ôn thẻ cũ thành chế độ Ôn lại của Phỏng vấn (chạy trước proxy.ts, nên viết cả hai dạng có và không có dấu / cuối).
  async redirects() {
    return [
      { source: "/review", destination: "/interview/review/", permanent: true },
      { source: "/review/:path*", destination: "/interview/review/", permanent: true },
      { source: "/en/review", destination: "/en/interview/review/", permanent: true },
      { source: "/en/review/:path*", destination: "/en/interview/review/", permanent: true },
      // Lộ trình là trang riêng /roadmap/ (06/12/2026): /interview/roadmap/ cũ 308 về đây, #chặng đi theo.
      ...LEGACY_ROADMAP_REDIRECTS,
      // Link cũ / gõ nhầm tới Luyện SQL: danh sách SQL nằm ở tab SQL của Bài tập.
      { source: "/sql-practice", destination: "/project/?track=sql#practice", permanent: false },
      { source: "/sql-practice/", destination: "/project/?track=sql#practice", permanent: false },
      { source: "/en/sql-practice", destination: "/en/project/?track=sql#practice", permanent: false },
      { source: "/en/sql-practice/", destination: "/en/project/?track=sql#practice", permanent: false },
      // Trang Mentor 1:1 đã gỡ (26/12/2026, chủ dự án: chưa cần). Link cũ đã chia sẻ về trang gói; 307 để sau này mở lại được.
      ...["", "/en"].flatMap((prefix) => [
        { source: `${prefix}/mentor`, destination: `${prefix}/pro/`, permanent: false },
        { source: `${prefix}/mentor/`, destination: `${prefix}/pro/`, permanent: false },
      ]),
      // Chặng "SQL và Git" tách thành hai chặng (29/12/2026), sổ ôn cũng tách theo.
      ...["", "/en"].map((prefix) => ({ source: `${prefix}/learn/so-on-sql-va-git/`, destination: `${prefix}/learn/so-on-sql/`, permanent: true })),
      // Bài đã gộp: ba bài generics thành một (generics-trong-java).
      ...["generics-type-erasure", "generics-wildcard-va-pecs"].flatMap((slug) => [
        { source: `/posts/${slug}`, destination: "/posts/generics-trong-java/", permanent: true },
        { source: `/posts/${slug}/`, destination: "/posts/generics-trong-java/", permanent: true },
        { source: `/en/posts/${slug}`, destination: "/en/posts/generics-trong-java/", permanent: true },
        { source: `/en/posts/${slug}/`, destination: "/en/posts/generics-trong-java/", permanent: true },
      ]),
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
