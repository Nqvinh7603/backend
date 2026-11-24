import type { MetadataRoute } from "next";

// Cài như app (Brave, Chrome, Safari "Thêm vào màn hình chính"): mở thẳng trang Hôm nay, không thanh địa chỉ.
// Màu lấy từ token (globals.css): nền sáng --background, thanh tiêu đề navy của logo. Không có service worker.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sổ ôn Backend",
    short_name: "Sổ ôn",
    description: "Ôn phỏng vấn Java backend mỗi ngày: lộ trình, bài viết, câu hỏi phỏng vấn, mô phỏng và bài tập.",
    lang: "vi",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#fafbfc",
    theme_color: "#1e3a8a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Phỏng vấn: Ôn lại", url: "/interview/review/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Bài viết", url: "/posts/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
