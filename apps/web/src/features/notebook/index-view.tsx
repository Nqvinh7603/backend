import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BandPanel, BandStat, BandStats, BandTitle, HubBand } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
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
// (đã viết / tổng), giá hoặc "Đã sở hữu"; cuốn chưa có trang nào là "Sắp ra" (không link). Trọn bộ nằm trong khung bên phải
// của dải navy đầu trang (14/12/2026): bìa thật của từng cuốn, giá mua lẻ gạch và giá trọn bộ.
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
  ];
  const pageTotal = NOTEBOOKS.reduce((sum, notebook) => sum + notebook.pages.length, 0);
  const separate = NOTEBOOKS.reduce((sum, notebook) => sum + notebook.priceVnd, 0);
  const cheapest = Math.min(...NOTEBOOKS.map((notebook) => notebook.priceVnd));
  const first = cards.find((card) => card.href);
  return (
    <>
      <HubBand
        labelledBy="notebooks-title"
        panel={
          <BandPanel tab={text.comboTitle} label={text.pages(pageTotal)}>
            <div className="flex h-full flex-col gap-4 p-4">
              {/* Bìa thật của từng cuốn, một hàng chia đều bề ngang, giữa khung. */}
              <ul className="my-auto grid gap-2" style={{ gridTemplateColumns: `repeat(${NOTEBOOKS.length}, minmax(0, 1fr))` }} aria-hidden="true">
                {NOTEBOOKS.map((notebook) => (
                  <li key={notebook.id} data-nb-book={notebook.id}>
                    <NotebookCover id={notebook.id as CoverId} className="h-auto w-full" />
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                <p className="max-w-[22rem] text-meta text-muted-foreground">{text.comboTagline}</p>
                <p className="flex items-baseline gap-2">
                  {separate > NOTEBOOK_COMBO.priceVnd && <s className="text-meta text-muted-foreground tabular-nums">{formatVnd(separate, locale)}</s>}
                  <PriceOrOwned id="all" price={formatVnd(NOTEBOOK_COMBO.priceVnd, locale)} ownedLabel={text.owned} />
                </p>
              </div>
            </div>
          </BandPanel>
        }
      >
        <BandTitle id="notebooks-title" title={text.title} lead={text.lead} />
        <BandStats>
          <BandStat label={text.band.books}>{NOTEBOOKS.length}</BandStat>
          <BandStat label={text.band.pages}>{pageTotal}</BandStat>
          <BandStat label={text.band.from}>{formatVnd(cheapest, locale)}</BandStat>
        </BandStats>
        {first?.href && (
          <div className="mt-6">
            <Button asChild className="press">
              <Link href={first.href}>
                {text.band.open(first.title)}
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
        <p className="mt-4 text-meta text-muted-foreground">{text.lifetime}</p>
      </HubBand>
      <PostsTabs locale={locale} active="notebooks" className="mt-8" />
      <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
