import { cn } from "@/lib/utils";
import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import type { NotebookId } from "@/features/pro/notebooks";
import { BuyNotebookButton } from "./buy-button";
import { formatVnd, NOTEBOOK_COMBO, notebookHref } from "./catalog";
import { handFont } from "./font";
import { NotebookCover, type CoverId } from "./notebook-cover";
import { NotebookSheet } from "./notebook-sheet";
import { RecallMode } from "./recall-mode";
import { notebookStrings, type NotebookStrings } from "./strings";
import type { LocalNotebook, LocalPage } from "./types";

// Bảng mua (bản xem trước): mua cuốn này hoặc trọn bộ. Nút tạo đơn ở API rồi sang trang thanh toán Pro sẵn có (buy-button.tsx).
export function BuyPanel({ notebook, text }: { notebook: LocalNotebook; text: NotebookStrings }) {
  const labels = { owned: text.ownedToast, failed: text.orderFailed };
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6" aria-labelledby={`${notebook.id}-buy`}>
      <h2 id={`${notebook.id}-buy`} className="text-subhead text-foreground">
        {text.buyTitle(notebook.title)}
      </h2>
      <p className="mt-1 max-w-prose text-desc text-muted-foreground">{text.buyLead}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <BuyNotebookButton id={notebook.id as NotebookId} locale={notebook.locale} label={text.buy(formatVnd(notebook.priceVnd, notebook.locale))} labels={labels} />
        <BuyNotebookButton id="all" variant="outline" locale={notebook.locale} label={text.combo(formatVnd(NOTEBOOK_COMBO.priceVnd, notebook.locale))} labels={labels} />
      </div>
      <p className="mt-3 text-meta text-muted-foreground">{text.lifetime}</p>
    </section>
  );
}

function Toc({ notebook, text }: { notebook: LocalNotebook; text: NotebookStrings }) {
  return (
    <nav aria-label={text.pagesTitle} className="mt-6">
      <h2 className="text-label text-muted-foreground">{text.pagesTitle}</h2>
      <ol className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
        {notebook.pages.map((page) => (
          <li key={page.id} className="text-ui">
            {page.soon ? (
              <span className="text-muted-foreground">
                {page.index + 1}. {page.title} <span className="text-meta">({text.soon})</span>
              </span>
            ) : (
              <a href={`#${page.id}`} className="nb-tint inline-flex min-h-6 items-center font-medium underline-offset-4 hover:underline">
                {page.index + 1}. {page.title}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function SoonPage({ page, text }: { page: LocalPage; text: NotebookStrings }) {
  return (
    <div id={page.id} className="flex scroll-mt-20 items-center justify-between gap-4 border border-dashed border-border-strong px-5 py-4">
      <p className="text-item text-foreground">
        {page.index + 1}. {page.title}
      </p>
      <span className="text-tag text-muted-foreground">{text.soon}</span>
    </div>
  );
}

// Trang một cuốn. Bản đầy đủ (người có quyền) có nút "Che đáp án"; bản xem trước có bảng mua sau trang đầu.
// `isOwner`: chủ site thấy link qua lại giữa hai bản để soát (bản xem trước là trang tĩnh chỉ chứa phần mở).
export function BookView({ notebook }: { notebook: LocalNotebook }) {
  const text = notebookStrings(notebook.locale);
  const pageCount = notebook.pages.length;
  const firstWritten = notebook.pages.find((page) => !page.soon);
  const pages = notebook.pages.map((page) =>
    page.soon ? (
      <SoonPage key={page.id} page={page} text={text} />
    ) : (
      <NotebookSheet key={page.id} bookId={notebook.id} bookTitle={notebook.title} page={page} pageCount={pageCount} text={text} />
    ),
  );
  return (
    <div className={cn("nb-view", handFont.variable)} data-nb-book={notebook.id}>
      <Link href={notebookHref(notebook.locale)} className="inline-flex h-8 items-center gap-1.5 text-ui font-semibold text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" />
        {text.back}
      </Link>
      <header className="nb-head-panel mt-3 flex max-w-3xl items-start gap-5 p-4 sm:p-6">
        <NotebookCover id={notebook.id as CoverId} className="nb-cover-lift h-28 w-auto shrink-0 sm:h-36" />
        <div className="min-w-0">
          <h1 className="nb-tint text-title-sm sm:text-title">{notebook.title}</h1>
          <p className="mt-2 text-lead text-muted-foreground">{notebook.summary}</p>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-meta text-muted-foreground">
            <span>{text.pages(pageCount)}</span>
            <span>{formatVnd(notebook.priceVnd, notebook.locale)}</span>
            <Link
              href={notebook.preview ? notebookHref(notebook.locale, notebook.id) : `${notebookHref(notebook.locale, notebook.id)}preview/`}
              className="inline-flex min-h-6 items-center font-semibold text-primary underline-offset-4 hover:underline"
            >
              {notebook.preview ? text.ownerFull : text.ownerPreview}
            </Link>
          </p>
        </div>
      </header>
      <Toc notebook={notebook} text={text} />
      {notebook.preview ? (
        <div className="mt-6 space-y-8">
          {notebook.pages.map((page, index) => (
            <div key={page.id} className="space-y-8">
              {pages[index]}
              {page.id === firstWritten?.id && <BuyPanel notebook={notebook} text={text} />}
              {!page.soon && page.id !== firstWritten?.id && (
                <p className="-mt-6 flex items-center gap-1.5 text-meta text-muted-foreground">
                  <Lock className="size-3" aria-hidden />
                  {text.lockedPage}
                </p>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-6">
          <RecallMode label={text.recallMode} hint={text.recallModeHint}>
            {pages}
          </RecallMode>
        </div>
      )}
    </div>
  );
}
