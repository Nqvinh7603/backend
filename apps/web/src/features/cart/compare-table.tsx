import { Check, Minus } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/features/companion/mascot";
import { techStyle, type TechArtId } from "@/features/interview/tech-logo";
import { PlanArt, type PlanArtId } from "@/features/pro/plan-art";
import { formatVnd } from "@/features/pro/types";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { priceGap, splitNumber, type CompareTable, type RowId } from "./compare";
import { ItemArt, productTone, TechPlate } from "./item-art";
import type { CartProduct } from "./products";
import { cartStrings } from "./strings";

const logo = (id: TechArtId) => ({ tone: { "data-nb-book": "spring", style: techStyle(id) as CSSProperties | undefined }, art: <TechPlate logo={id} className="size-12" /> as ReactNode });
const drawn = (id: PlanArtId) => ({ tone: { "data-nb-book": "java-concurrency", style: undefined }, art: <PlanArt art={id} className="w-16" /> as ReactNode });
const ROW_ART: Record<RowId, { tone: { "data-nb-book": string; style?: CSSProperties }; art: ReactNode }> = {
  courses: logo("spring"),
  thisCourse: logo("spring"),
  otherCourses: logo("git"),
  reviewPr: drawn("diff"),
  labs: logo("monitor"),
  senior: logo("distributed"),
  ai: logo("ai"),
  otto: { ...drawn("cards"), art: <Mascot mood="happy" className="size-12" /> },
  answers: logo("java"),
  learn: logo("database"),
  pro: drawn("cards"),
  notebooks: logo("java"),
  books: logo("java"),
  each: logo("devops"),
  keepBooks: logo("database"),
};

// Các món đặt cạnh nhau thành thẻ có hình và giá, bấm là đổi món; quyền lợi bên dưới mỗi thứ một ô màu, số của từng món đứng cạnh nhau.
export function CartCompare({ locale, table, current, onPick, disabled }: { locale: Locale; table: CompareTable; current: CartProduct | null; onPick: (product: CartProduct) => void; disabled?: boolean }) {
  const t = cartStrings(locale);
  const isThree = table.columns.length > 2;
  // Tên ngắn trong ô: loại món; hai cuốn sổ tay cùng loại thì phải ghi tên.
  const short = (product: CartProduct) => (product.kind === "notebook" ? product.name : t.shortKinds[product.kind]);
  return (
    <section aria-labelledby="cart-compare" className="min-w-0">
      <h2 id="cart-compare" className="scroll-mt-20 text-title-sm text-balance text-foreground sm:text-title">
        {table.title}
      </h2>
      <p className="mt-1 max-w-prose text-lead text-pretty text-muted-foreground">{table.lead}</p>
      <ul className={cn("mt-5 grid gap-4", isThree ? "md:grid-cols-3" : "sm:grid-cols-2")}>
        {table.columns.map((product) => {
          const isCurrent = product.key === current?.key;
          const gap = priceGap(locale, product, current);
          return (
            <li key={product.key} {...productTone(product)} className={cn("ct flex min-w-0 items-end justify-between gap-4 rounded-2xl border p-5 sm:p-6", isCurrent && "ring-2 ring-primary")}>
              <div className="min-w-0">
                <h3 className="text-subhead text-pretty">{product.name}</h3>
                <p className="mt-1 text-title text-(--nb-tint) tabular-nums sm:text-display">{formatVnd(product.price)}</p>
                <p className="min-h-5 text-ui text-muted-foreground tabular-nums">{gap}</p>
                {isCurrent ? (
                  <p className="mt-3 flex min-h-11 items-center gap-1.5 text-ui font-semibold text-primary">
                    <Check aria-hidden="true" className="size-4.5 shrink-0" />
                    {t.inCart}
                  </p>
                ) : (
                  <Button className="mt-3 h-11 min-w-28" variant="outline" disabled={disabled} aria-label={t.chooseName(product.name)} onClick={() => onPick(product)}>
                    {t.choose}
                  </Button>
                )}
              </div>
              <ItemArt product={product} className={product.kind === "notebook" || product.kind === "combo" ? "w-20" : product.kind === "course" ? "size-20" : "w-28 sm:w-36"} />
            </li>
          );
        })}
      </ul>
      <h3 className="sr-only">{t.feature}</h3>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {table.rows.map((row) => {
          const { tone, art } = ROW_ART[row.id];
          return (
            <li key={row.id} {...tone} className="ct flex min-w-0 sm:min-h-40 flex-col justify-between gap-4 rounded-2xl border p-4 sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <h4 className="min-w-0 text-item font-semibold text-pretty">{row.label}</h4>
                {art}
              </div>
              <dl className={cn("grid gap-3", isThree ? "grid-cols-3" : "grid-cols-2")}>
                {row.cells.map((cell, index) => (
                  <div key={table.columns[index].key} className="min-w-0">
                    <dt className="text-meta text-pretty text-muted-foreground">{short(table.columns[index])}</dt>
                    <dd className="mt-0.5">
                      <Value value={cell} yes={t.yes} no={t.no} />
                    </dd>
                  </div>
                ))}
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="mt-4">
        <Link href={localePath(locale, "/pro/")} prefetch={false} className="inline-flex min-h-11 items-center text-ui font-medium text-primary underline-offset-4 hover:underline">
          {t.fullCompare}
        </Link>
      </p>
    </section>
  );
}

function Value({ value, yes, no }: { value: boolean | string; yes: string; no: string }) {
  if (value === true) return <Check role="img" aria-label={yes} strokeWidth={2.5} className="size-7 text-success" />;
  if (value === false) return <Minus role="img" aria-label={no} className="size-7 text-muted-foreground" />;
  const parts = splitNumber(value);
  if (!parts) return <span className="block py-1 text-ui font-semibold text-pretty">{value}</span>;
  return (
    <span className="block text-ui text-pretty text-muted-foreground tabular-nums">
      {parts.before} <span className="text-stat text-(--nb-tint)">{parts.number}</span> {parts.after}
    </span>
  );
}
