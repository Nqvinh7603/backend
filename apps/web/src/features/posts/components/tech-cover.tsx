import { cn } from "@/lib/utils";
import type { CoverFamily } from "../tech-logos";

type Props = { family: CoverFamily; className?: string; priority?: boolean };

// Ảnh bìa theo họ chủ đề: logo công nghệ lớn + sơ đồ nhỏ của khái niệm, góc vuông, lưới bản vẽ.
// Hai bản sáng/tối vẽ sẵn (scripts/build-covers.mjs); ảnh chỉ trang trí nên alt rỗng.
export function TechCover({ family, className, priority }: Props) {
  const loading = priority ? "eager" : "lazy";
  return (
    <div className={cn("relative overflow-hidden bg-muted", className)} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh tĩnh đã tối ưu sẵn, không cần qua bộ tối ưu ảnh */}
      <img src={`/covers/${family}.webp`} alt="" width={1200} height={600} loading={loading} decoding="async" className="absolute inset-0 size-full object-cover dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/covers/${family}-dark.webp`} alt="" width={1200} height={600} loading={loading} decoding="async" className="absolute inset-0 hidden size-full object-cover dark:block" />
    </div>
  );
}
