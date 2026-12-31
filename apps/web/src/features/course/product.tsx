import { cn } from "@/lib/utils";
import type { CourseContent, ProductFigure } from "./catalog/types";

// Ảnh, lệnh và con số thật lấy từ bản lời giải đang chạy. Nằm trong mục mà nó minh hoạ (product.place), không phải một mục riêng.
export function CourseProduct({ product }: { product: NonNullable<CourseContent["product"]> }) {
  const tables = product.figures.filter((figure) => figure.kind === "table").length;
  return (
    <div className="mt-8">
      <h3 className="text-item text-foreground">{product.title}</h3>
      <p className="mt-1 text-desc text-pretty text-muted-foreground">{product.lead}</p>
      {/* Hai bảng số nhỏ đứng cạnh nhau khi đủ rộng; ảnh và khung lệnh chiếm cả hàng. */}
      <div className="mt-4 grid gap-x-6 gap-y-8 @min-[44rem]:grid-cols-2">
        {product.figures.map((figure) => (
          <figure key={figure.caption} className={cn("min-w-0", (figure.kind !== "table" || tables === 1) && "@min-[44rem]:col-span-2")}>
            <Figure figure={figure} />
            <figcaption className="mt-2 text-ui text-pretty text-muted-foreground">{figure.caption}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

const FRAME = "overflow-hidden rounded-2xl border border-border bg-card shadow-card";

function Figure({ figure }: { figure: ProductFigure }) {
  if (figure.kind === "image")
    return (
      <div className={FRAME}>
        {/* eslint-disable @next/next/no-img-element -- ảnh webp đã nén sẵn, hai bản theo chế độ sáng tối */}
        <img src={figure.light} alt={figure.alt} width={figure.width} height={figure.height} loading="lazy" decoding="async" className="h-auto w-full dark:hidden" />
        <img src={figure.dark} alt={figure.alt} width={figure.width} height={figure.height} loading="lazy" decoding="async" className="hidden h-auto w-full dark:block" />
        {/* eslint-enable @next/next/no-img-element */}
      </div>
    );
  if (figure.kind === "terminal")
    return (
      <div className={FRAME}>
        <p className="border-b border-border bg-muted px-4 py-2 text-meta font-medium text-foreground">{figure.title}</p>
        <pre tabIndex={0} aria-label={figure.title} className="scrollbar-clean overflow-x-auto p-4 font-mono text-meta leading-6 text-foreground outline-none focus-visible:inset-ring-2 focus-visible:inset-ring-ring">
          {figure.text}
        </pre>
      </div>
    );
  return (
    <div className={FRAME}>
      <table className="w-full text-ui text-foreground">
        <caption className="sr-only">{figure.title}</caption>
        <thead className="border-b border-border bg-muted text-left text-meta">
          <tr>
            {figure.head.map((cell, index) => (
              <th key={cell} scope="col" className={index === 0 ? "px-4 py-2 font-medium" : "px-4 py-2 text-right font-medium"}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {figure.rows.map(([label, ...values]) => (
            <tr key={label}>
              <th scope="row" className="px-4 py-3 text-left font-normal">
                {label}
              </th>
              {values.map((value, index) => (
                <td key={value} className={`px-4 py-3 text-right tabular-nums ${index === values.length - 1 ? "text-item" : "text-muted-foreground"}`}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
