import path from "node:path";
import type { NextConfig } from "next";

// Gốc repo: bài viết (src/content/posts) và dữ liệu dùng chung (src/data, src/lib/i18n.ts) nằm ở đó,
// dùng chung với site Astro cũ cho tới lúc chuyển hẳn.
const repoRoot = path.join(__dirname, "../..");
// Spring Boot chạy cùng máy; trình duyệt chỉ thấy một origin, /api/* được chuyển tiếp sang đây.
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8080";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  output: "standalone",
  // URL trang có dấu / ở cuối, giống site cũ. Next không tự chuyển hướng (sẽ đụng cả /api/*);
  // proxy.ts thêm dấu / cho trang, /api giữ nguyên cho Spring Boot.
  trailingSlash: true,
  skipTrailingSlashRedirect: true,
  outputFileTracingRoot: repoRoot,
  turbopack: {
    root: repoRoot,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
