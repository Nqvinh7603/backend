import type { MetadataRoute } from "next";
import { GATED_PREFIXES } from "@/features/access/gate";

// Máy tìm kiếm: đọc phần công khai, bỏ qua phần cần đăng nhập (dù có vào cũng chỉ gặp trang đăng nhập).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: GATED_PREFIXES.flatMap((prefix) => [`${prefix}/`, `/en${prefix}/`]) } };
}
