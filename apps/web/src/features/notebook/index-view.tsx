import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import type { NotebookId } from "@/features/pro/notebooks";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { formatVnd, isWritten, NOTEBOOK_COMBO, NOTEBOOKS, notebookHref } from "./catalog";
import { NotebookCover, type CoverId } from "./notebook-cover";
import { PriceOrOwned } from "./owned-badge";
import { ProComboCard } from "./pro-combo-card";
import { notebookStrings } from "./strings";

type Card = {
  id: CoverId;
  title: string;
  tagline: string;
  meta: string;
  price: number;
  href?: string;
  isSoon: boolean;
};

// Mục lục Sổ tay: lưới thẻ bìa 3/2/1 cột (như Thư viện: khung kẻ tóc, không bóng mờ). Mỗi thẻ mang màu của cuốn (data-nb-book):
// vùng bìa nền nhạt cùng màu, tên sách và ô vuông trước số trang tô màu cuốn. Thẻ: bìa, tên, một câu, số trang
// (đã viết / tổng), giá hoặc "Đã sở hữu"; cuốn chưa có trang nào là "Sắp ra" (không link). Cuối là thẻ trọn bộ.
export function NotebookIndex({ locale }: { locale: Locale }) {
  const text = notebookStrings(locale);
  const cards: Card[] = [
    ...NOTEBOOKS.map((notebook) => {
      const written = notebook.pages.filter(isWritten).length;
      return {
        id: notebook.id as CoverId,
        title: notebook.title[locale],
        tagline: notebook.summary[locale],
        meta: written > 0 ? text.pagesWritten(written, notebook.pages.length) : text.pages(notebook.pages.length),
        price: notebook.priceVnd,
        href: written > 0 ? notebookHref(locale, notebook.id) : undefined,
        isSoon: written === 0,
      };
    }),
    {
      id: "all",
      title: text.comboTitle,
      tagline: text.comboTagline,
      meta: text.pages(NOTEBOOKS.reduce((sum, notebook) => sum + notebook.pages.length, 0)),
      price: NOTEBOOK_COMBO.priceVnd,
      isSoon: false,
    },
  ];
  return (
    <>
      <PageHeader title={text.title} lead={text.lead} />
      <p className="mt-3 text-desc text-muted-foreground">{text.lifetime}</p>
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const body = (
            <>
              <div className="nb-card-top flex justify-center px-6 py-6">
                <NotebookCover id={card.id} className={cn("nb-cover-lift h-44 w-auto", card.isSoon && "nb-cover-soon")} />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="nb-tint text-item">{card.title}</h2>
                <p className="mt-1 line-clamp-2 text-desc text-muted-foreground">{card.tagline}</p>
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <span className="nb-chip text-meta text-muted-foreground">{card.meta}</span>
                  {card.isSoon ? (
                    <span className="text-tag text-muted-foreground">{text.soon}</span>
                  ) : (
                    <PriceOrOwned id={card.id as NotebookId | "all"} price={formatVnd(card.price, locale)} ownedLabel={text.owned} />
                  )}
                </div>
              </div>
            </>
          );
          return (
            <li key={card.id} className="flex" data-nb-book={card.id}>
              {card.href ? (
                <Link href={card.href} className="nb-card flex w-full flex-col border border-border bg-card transition-colors">
                  {body}
                </Link>
              ) : (
                <div className="flex w-full flex-col border border-border bg-card" aria-disabled={card.isSoon || undefined}>
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <ProComboCard locale={locale} />
    </>
  );
}
