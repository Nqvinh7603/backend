import type { MetadataRoute } from "next";
import { AUTH_PREFIXES, DATA_PREFIXES, ROBOTS_GATED_PREFIXES } from "@/features/access/gate";
import { absoluteUrl } from "@/lib/seo";

// Máy tìm kiếm: đọc phần công khai, bỏ qua phần cần đăng nhập (dù có vào cũng chỉ gặp trang đăng nhập), màn xác thực,
// dữ liệu JSON và API. Trang công khai mà noindex (huỷ đăng ký, ôn thẻ) không chặn ở đây, để máy tìm kiếm đọc được meta noindex.
export default function robots(): MetadataRoute.Robots {
  const prefixes = [...ROBOTS_GATED_PREFIXES, ...AUTH_PREFIXES, ...DATA_PREFIXES];
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", ...prefixes.flatMap((prefix) => [`${prefix}/`, `/en${prefix}/`])] },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
