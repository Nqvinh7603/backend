import { cn } from "@/lib/utils";

type Props = { src: string; className?: string; priority?: boolean; sizes?: string };

// Ảnh bìa 1200×630 (SVG vẽ sẵn, hoặc ảnh tự làm). Trang trí, chữ trên bìa lặp lại tiêu đề nên alt rỗng.
// Khung mặc định 16:9: ảnh phủ kín, cắt 40px mỗi bên (vùng an toàn của bìa đã chừa sẵn).
export function PostCover({ src, className, priority }: Props) {
  return (
    <div className={cn("relative aspect-video overflow-hidden bg-muted", className)} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh, không cần qua bộ tối ưu ảnh */}
      <img
        src={src}
        alt=""
        width={1200}
        height={630}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
        decoding="async"
        className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none dark:brightness-[0.9]"
      />
    </div>
  );
}
