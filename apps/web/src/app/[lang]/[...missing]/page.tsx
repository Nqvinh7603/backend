import { notFound } from "next/navigation";

// Đường dẫn không khớp route nào dưới /[lang] (ví dụ /sql-practice/x/): gọi notFound() để hiện app/[lang]/not-found.tsx
// trong khung site, thay vì 404 mặc định của Next ở gốc app.
// Một tham số mẫu cho build; đọc params trước (như mọi trang động) để khung dựng sẵn dừng ở đây, notFound() chạy lúc request.
export function generateStaticParams() {
  return [{ missing: ["404"] }];
}

// Partial Prefetching gửi khung dựng sẵn (200) cho URL chưa dựng rồi mới tới notFound(): soft-404 ở lần mở đầu mỗi URL.
// 'navigation' bắt lần đầu chờ dựng xong cả trang, nên notFound() nổ trước khi gửi gì: trả đúng 404.
export const ensureStatic = "navigation";

export default async function Missing({ params }: PageProps<"/[lang]/[...missing]">) {
  await params;
  notFound();
}
