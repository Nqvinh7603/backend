import { Check, Minus } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { priceGap, type CompareTable } from "./compare";
import type { CartProduct } from "./products";
import { cartStrings } from "./strings";

// Món đang chọn tô cả cột; cột khác có nút đổi ngay tại bảng và số tiền chênh so với món đang chọn.
export function CartCompare({ locale, table, current, onPick, disabled }: { locale: Locale; table: CompareTable; current: CartProduct | null; onPick: (product: CartProduct) => void; disabled?: boolean }) {
  const t = cartStrings(locale);
  const isWide = table.columns.length > 2;
  return (
    <section aria-labelledby="cart-compare" className="min-w-0 rounded-2xl border border-border bg-card shadow-card">
      <div className="p-5 sm:p-6">
        <h2 id="cart-compare" className="scroll-mt-20 text-heading text-balance text-foreground">
          {table.title}
        </h2>
        <p className="mt-1 max-w-prose text-ui text-pretty text-muted-foreground">{table.lead}</p>
      </div>
      <div className="overflow-x-auto border-t border-border" tabIndex={isWide ? 0 : undefined} role={isWide ? "region" : undefined} aria-labelledby={isWide ? "cart-compare" : undefined}>
        <table className={cn("w-full table-fixed border-collapse text-left", isWide && "min-w-[36rem]")}>
          <thead>
            <tr>
              <th scope="col" className={cn("px-4 py-4 align-bottom text-meta font-medium text-muted-foreground sm:px-6", isWide ? "w-[28%]" : "w-[34%]")}>
                {t.feature}
              </th>
              {table.columns.map((product) => {
                const isCurrent = product.key === current?.key;
                const gap = priceGap(locale, product, current);
                return (
                  <th key={product.key} scope="col" className={cn("px-3 py-4 align-top font-normal sm:px-5", isCurrent && "bg-primary-light")}>
                    <span className="block text-ui font-semibold text-pretty text-foreground">{product.name}</span>
                    <span className="mt-1 block text-heading font-semibold text-foreground tabular-nums">{formatVnd(product.price)}</span>
                    <span className="block min-h-5 text-meta text-muted-foreground tabular-nums">{gap}</span>
                    {isCurrent ? (
                      <span className="mt-2 flex min-h-11 items-center gap-1.5 text-ui font-medium text-primary md:min-h-9">
                        <Check aria-hidden="true" className="size-4 shrink-0" />
                        {t.inCart}
                      </span>
                    ) : (
                      <Button variant="outline" className="mt-2 h-11 w-full max-w-44 md:h-9" disabled={disabled} aria-label={t.chooseName(product.name)} onClick={() => onPick(product)}>
                        {t.choose}
                      </Button>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.label} className="border-t border-border">
                <th scope="row" className="px-4 py-3 align-top text-ui font-normal text-pretty text-muted-foreground sm:px-6">
                  {row.label}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={table.columns[index].key} className={cn("px-3 py-3 align-top text-ui text-pretty text-foreground tabular-nums sm:px-5", table.columns[index].key === current?.key && "bg-primary-light")}>
                    {typeof cell === "string" ? cell : cell ? <Check role="img" aria-label={t.yes} className="size-4.5 text-success" /> : <Minus role="img" aria-label={t.no} className="size-4.5 text-muted-foreground" />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border px-4 py-3 sm:px-6">
        <Link href={localePath(locale, "/pro/")} prefetch={false} className="inline-flex min-h-6 items-center text-ui font-medium text-primary underline-offset-4 hover:underline">
          {t.fullCompare}
        </Link>
      </p>
    </section>
  );
}
