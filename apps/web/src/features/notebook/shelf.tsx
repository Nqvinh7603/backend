"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { NotebookId } from "@/features/pro/notebooks";
import type { Locale } from "@/lib/i18n";
import { BuyNotebookButton } from "./buy-button";
import { NotebookCover, type CoverId } from "./notebook-cover";
import { OwnedLabel, useOwnsNotebook } from "./owned-badge";
import { notebookStrings } from "./strings";

// sample: trang đọc thử vẽ sẵn trên server từ dữ liệu ĐÃ CẮT (localNotebook preview), nên không có chữ nào của phần khoá ở đây.
export type ShelfBook = { id: CoverId; title: string; summary: string; meta: string; price: string; href: string; sample: ReactNode };

// Kệ sách và cuốn đang mở. Mỗi cuốn là một nút; mọi cuốn mở đều nằm trong HTML (data-closed: ẩn bằng display, từ 860px bằng visibility để khung giữ nguyên chiều cao), nên link vẫn có khi chưa có JS.
export function NotebookShelf({ locale, books, children }: { locale: Locale; books: ShelfBook[]; children: ReactNode }) {
  const text = notebookStrings(locale);
  const [openId, setOpenId] = useState(books[0]?.id);
  return (
    <div className="ns-in">
      <div className="ns-lead">{children}</div>
      <ul className="ns-shelf" aria-label={text.shelf}>
        {books.map((book) => {
          const isOpen = book.id === openId;
          return (
            <li key={book.id} className="ns-slot" data-nb-book={book.id} data-open={isOpen || undefined}>
              <button type="button" className="ns-book" aria-pressed={isOpen} aria-controls={`book-${book.id}`} aria-label={book.title} onClick={() => setOpenId(book.id)}>
                <NotebookCover id={book.id} />
              </button>
              <span className="ns-plank" aria-hidden="true">
                <span>{book.title}</span>
                <PlankPrice book={book} ownedLabel={text.owned} />
              </span>
            </li>
          );
        })}
        <li className="ns-slot" data-filler aria-hidden="true">
          <span className="ns-plank" />
        </li>
      </ul>
      <div className="ns-opens">
        {books.map((book) => (
          <OpenBook key={book.id} locale={locale} book={book} hidden={book.id !== openId} />
        ))}
      </div>
    </div>
  );
}

function PlankPrice({ book, ownedLabel }: { book: ShelfBook; ownedLabel: string }) {
  const isOwned = useOwnsNotebook(book.id as NotebookId);
  return <span>{isOwned ? ownedLabel : book.price}</span>;
}

function OpenBook({ locale, book, hidden }: { locale: Locale; book: ShelfBook; hidden: boolean }) {
  const text = notebookStrings(locale);
  const isOwned = useOwnsNotebook(book.id as NotebookId);
  return (
    <article id={`book-${book.id}`} className="ns-open" data-nb-book={book.id} data-closed={hidden || undefined} aria-labelledby={`book-${book.id}-title`}>
      <div className="ns-left">
        <h2 id={`book-${book.id}-title`} className="ns-left-title">
          {book.title}
        </h2>
        <p className="ns-left-text">{book.summary}</p>
        <p className="mt-2 text-ui">{book.meta}</p>
        <p className="ns-left-price" data-owned={isOwned || undefined}>{isOwned ? <OwnedLabel label={text.owned} /> : <Price value={book.price} />}</p>
        <div className="ns-buy">
          {!isOwned && <BuyNotebookButton id={book.id as NotebookId} locale={locale} label={text.buyShort} labels={{ owned: text.ownedToast, failed: text.orderFailed }} />}
          <Link href={book.href} className="ns-read">
            {isOwned ? text.open : text.trial}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
      {book.sample}
    </article>
  );
}

// Số tiền lớn, đơn vị nhỏ hơn ("VND" ở bản tiếng Anh dài, cùng cỡ thì tràn cột).
function Price({ value }: { value: string }) {
  const [amount, unit] = value.split(" ");
  return (
    <>
      {amount} <span className="ns-currency">{unit}</span>
    </>
  );
}

// Giá và nút mua trọn bộ ở cột trái. Đã có cả bộ thì chỉ còn nhãn.
export function NotebookSetOffer({ locale, name, price, separate, firstHref }: { locale: Locale; name: string; price: string; separate?: string; firstHref: string }) {
  const text = notebookStrings(locale);
  const isOwned = useOwnsNotebook("all");
  return (
    <div className="ns-set">
      <p className="ns-set-name">
        {name}
        {separate && !isOwned && <s className="ml-3 font-medium text-muted-foreground tabular-nums">{separate}</s>}
      </p>
      <p className="ns-set-price" data-owned={isOwned || undefined}>{isOwned ? <OwnedLabel label={text.owned} /> : <Price value={price} />}</p>
      {/* Có hay chưa có đều là một nút cùng cỡ, nên kệ bên dưới không nhảy khi biết quyền sở hữu. */}
      <div className="ns-buy mt-3">
        {isOwned ? (
          <Link href={firstHref} className="ps-action press">
            {text.open}
            <ArrowRight className="size-5" aria-hidden="true" />
          </Link>
        ) : (
          <BuyNotebookButton id="all" locale={locale} label={text.buySet} labels={{ owned: text.ownedToast, failed: text.orderFailed }} />
        )}
      </div>
      <p className="mt-3 text-ui text-muted-foreground">{text.lifetime}</p>
    </div>
  );
}
