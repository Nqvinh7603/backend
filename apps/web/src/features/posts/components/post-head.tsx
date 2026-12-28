// Đầu bài: tên và mô tả, chữ thường trên nền trang (28/12/2026: bỏ thẻ màu và logo, vào bài là đọc).
export function PostHead({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h1 className="text-title-sm text-balance text-foreground sm:text-title">{title}</h1>
      <p className="mt-3 max-w-prose text-lead text-pretty text-muted-foreground">{description}</p>
    </div>
  );
}
