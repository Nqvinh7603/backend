import { notFound } from "next/navigation";

// Đường dẫn không khớp route nào dưới /[lang] (ví dụ /sql-practice/x/): gọi notFound() để hiện app/[lang]/not-found.tsx
// trong khung site, thay vì 404 mặc định của Next ở gốc app.
// Một tham số mẫu cho build; đọc params trước (như mọi trang động) để khung dựng sẵn dừng ở đây, notFound() chạy lúc request.
export function generateStaticParams() {
  return [{ missing: ["404"] }];
}

export default async function Missing({ params }: PageProps<"/[lang]/[...missing]">) {
  await params;
  notFound();
}
