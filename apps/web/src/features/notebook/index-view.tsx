import Link from "next/link";
import { StageBody, StagePage, StageTitle } from "@/components/page-stage";
import { PostsTabs } from "@/features/posts/components/posts-tabs";
import type { NotebookId } from "@/features/pro/notebooks";
import type { Locale } from "@/lib/i18n";
import { formatVnd, isWritten, localNotebook, NOTEBOOK_COMBO, NOTEBOOKS, notebookHref } from "./catalog";
import type { CoverId } from "./notebook-cover";
import { handFont } from "./font";
import { NotebookBlock } from "./notebook-sheet";
import { PriceOrOwned } from "./owned-badge";
import { ProComboCard } from "./pro-combo-card";
import { NotebookSetOffer, NotebookShelf, type ShelfBook } from "./shelf";
import { notebookStrings } from "./strings";
import "./shelf.css";

// Mục lục Sổ tay (dựng lại 23/12/2026): kệ sách là phần chính. Bên trái giá và nút mua trọn bộ, bên phải cuốn đang mở (giá, nút mua, khái
// niệm đọc thử đầu tiên), dưới là kệ. Dưới nữa: tên các trang của từng cuốn, rồi combo Pro. Cuốn chưa có trang nào không lên kệ.
export function NotebookIndex({ locale }: { locale: Locale }) {
  const text = notebookStrings(locale);
  const onShelf = NOTEBOOKS.filter((notebook) => notebook.pages.some(isWritten));
  const separate = NOTEBOOKS.reduce((sum, notebook) => sum + notebook.priceVnd, 0);
  const books: ShelfBook[] = onShelf.map((notebook) => {
    const page = localNotebook(notebook, locale, { preview: true }).pages.find((item) => !item.soon);
    const block = page?.blocks[0];
    const written = notebook.pages.filter(isWritten).length;
    return {
      id: notebook.id as CoverId,
      title: notebook.title[locale],
      summary: notebook.summary[locale],
      meta: written === notebook.pages.length ? text.pages(written) : text.pagesWritten(written, notebook.pages.length),
      price: formatVnd(notebook.priceVnd, locale),
      href: notebookHref(locale, notebook.id),
      sample: (
        <div className={`${handFont.variable} nb-sheet ns-right`}>
          <div className="nb-spiral" aria-hidden />
          <div className="nb-body">
            <ol className="nb-grid">{block && <NotebookBlock block={block} text={text} />}</ol>
          </div>
        </div>
      ),
    };
  });
  return (
    <StagePage>
      <section aria-labelledby="notebooks-title" className="ps-stage">
        <NotebookShelf locale={locale} books={books}>
          <StageTitle id="notebooks-title" title={text.title} lead={text.lead} />
          <NotebookSetOffer locale={locale} firstHref={books[0].href} name={text.comboTitle} price={formatVnd(NOTEBOOK_COMBO.priceVnd, locale)} separate={separate > NOTEBOOK_COMBO.priceVnd ? formatVnd(separate, locale) : undefined} />
        </NotebookShelf>
      </section>
      <StageBody className="pt-4 sm:pt-6">
        <PostsTabs locale={locale} active="notebooks" className="" />
        <h2 className="mt-8 text-heading text-foreground">{text.inside}</h2>
        <ul className="ns-toc mt-5">
          {onShelf.map((notebook) => (
            <li key={notebook.id} className="ns-row" data-nb-book={notebook.id}>
              <Link href={notebookHref(locale, notebook.id)} prefetch={false} className="ns-row-head">
                <span className="ns-row-title text-subhead">{notebook.title[locale]}</span>
                <PriceOrOwned id={notebook.id as NotebookId} price={formatVnd(notebook.priceVnd, locale)} ownedLabel={text.owned} />
              </Link>
              <ol className="ns-row-pages">
                {notebook.pages.map((page, index) => (
                  <li key={page.id}>
                    <span className="nb-tint font-semibold tabular-nums">{index + 1}</span>
                    <span>
                      {typeof page.title === "string" ? page.title : page.title[locale]}
                      {!isWritten(page) && <span className="text-muted-foreground"> ({text.soon})</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
        <ProComboCard locale={locale} />
      </StageBody>
    </StagePage>
  );
}
