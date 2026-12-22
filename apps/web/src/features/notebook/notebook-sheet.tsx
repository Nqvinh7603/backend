import { Lock } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { NotebookIcon, type CoverId } from "./notebook-cover";
import type { LocalArt, LocalBlock, LocalPage } from "./types";
import type { NotebookStrings } from "./strings";
import "./notebook.css";

// Chữ trong dữ liệu: `code` thành chữ mono, còn lại là chữ thường (không HTML).
export function Inline({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/(`[^`]+`)/)
        .map((part, index) =>
          part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={index}>{part.slice(1, -1)}</code> : <Fragment key={index}>{part}</Fragment>,
        )}
    </>
  );
}

function Art({ art }: { art: LocalArt }) {
  switch (art.kind) {
    case "table":
      return (
        <table className="nb-table">
          <thead>
            <tr>
              {art.head.map((cell, index) => (
                <th key={index} scope="col">
                  <Inline text={cell} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {art.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index}>
                    <Inline text={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "code":
      return (
        <div className="nb-code">
          {art.lines.map((line, index) => (
            <code key={index}>
              {line.code}
              {line.note && <span className="nb-code-note">{`  // ${line.note}`}</span>}
            </code>
          ))}
        </div>
      );
    case "flow":
      return (
        <p className="nb-flow">
          {art.steps.map((step, index) => (
            <Fragment key={index}>
              {index > 0 && (
                <span className="nb-flow-arrow" aria-hidden>
                  →
                </span>
              )}
              <span className="nb-flow-step">
                <Inline text={step} />
              </span>
            </Fragment>
          ))}
        </p>
      );
    case "layers":
      return (
        <ol className="nb-layers">
          {art.items.map((item, index) => (
            <li key={index}>
              <strong>
                <Inline text={item.label} />
              </strong>
              {item.note && (
                <span className="nb-code-note">
                  {" "}
                  · <Inline text={item.note} />
                </span>
              )}
            </li>
          ))}
        </ol>
      );
  }
}

export function NotebookBlock({ block, text }: { block: LocalBlock; text: NotebookStrings }) {
  return (
    <li className="nb-block" data-nb-block={block.locked ? undefined : block.id} data-locked={block.locked ? "" : undefined}>
      <h3 className="nb-block-head">
        <span className="nb-num nb-hand">{block.number}</span>
        <span className="nb-heading nb-hand">{block.title}</span>
        {block.locked && <Lock className="size-4 shrink-0 text-muted-foreground" aria-label={text.locked} />}
      </h3>
      {block.locked ? (
        <div className="nb-locked-lines" aria-hidden>
          <span />
          <span />
          <span />
        </div>
      ) : (
        <>
          <p className="nb-reveal-hint">{text.reveal}</p>
          <div className="nb-content">
            <p className="nb-key">
              <Inline text={block.key} />
            </p>
            {block.points.length > 0 && (
              <ul className="nb-points">
                {block.points.map((point, index) => (
                  <li key={index}>
                    <Inline text={point} />
                  </li>
                ))}
              </ul>
            )}
            {block.art && (
              <div className="nb-art">
                <Art art={block.art} />
              </div>
            )}
            {block.hook && (
              <p className="nb-hook nb-hand">
                {text.hookLabel}: <Inline text={block.hook} />
              </p>
            )}
          </div>
        </>
      )}
    </li>
  );
}

// Một trang sổ: dải đầu màu của cuốn (data-nb-book), thân chữ tối trên giấy. Dùng cho trang web (đọc, bản xem trước) và bản xuất ảnh (`isExport`: luôn sáng, rộng 1080px).
export function NotebookSheet({
  bookId,
  bookTitle,
  page,
  pageCount,
  text,
  isExport,
}: {
  bookId: string;
  bookTitle: string;
  page: LocalPage;
  pageCount: number;
  text: NotebookStrings;
  isExport?: boolean;
}) {
  const hasFooter = page.questions.length > 0 || page.recall.length > 0;
  return (
    <article id={page.id} className="nb-sheet scroll-mt-20" data-nb-book={bookId} data-export={isExport ? "" : undefined} data-nb-sheet={page.id} aria-labelledby={`${page.id}-title`}>
      <div className="nb-spiral" aria-hidden />
      <div className="nb-body">
        <header className="nb-band flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="flex min-w-0 items-center gap-4">
            <NotebookIcon id={bookId as CoverId} className="size-14 shrink-0 max-sm:size-10" />
            <div className="min-w-0">
              <h2 id={`${page.id}-title`} className="nb-title nb-hand">
                {bookTitle}
              </h2>
              <p className="nb-subject nb-hand">
                {text.subject}: {page.title}
              </p>
            </div>
          </div>
          <p className="nb-page-no nb-hand">{text.page(page.index + 1, pageCount)}</p>
        </header>
        <ol className="nb-grid">
          {page.blocks.map((block) => (
            <NotebookBlock key={block.id} block={block} text={text} />
          ))}
        </ol>
        {hasFooter && (
          <div className="nb-foot">
            {page.questions.length > 0 && (
              <section className="nb-box" aria-label={text.interviewTitle}>
                <h3 className="nb-box-title nb-hand">{text.interviewTitle}</h3>
                <ol className="space-y-1.5">
                  {page.questions.map((item, index) => (
                    <li key={index}>
                      <p className="nb-q">
                        {item.href && !isExport ? (
                          <Link href={item.href}>
                            <Inline text={item.q} />
                          </Link>
                        ) : (
                          <Inline text={item.q} />
                        )}
                      </p>
                      <p className="nb-a">
                        → <Inline text={item.a} />
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {page.recall.length > 0 && (
              <section id={`${page.id}-recall`} className="nb-box scroll-mt-20" aria-label={text.recallTitle}>
                <h3 className="nb-box-title nb-hand">{text.recallTitle}</h3>
                <ul className="nb-recall">
                  {page.recall.map((line, index) => (
                    <li key={index} data-nb-recall={index}>
                      <span className="nb-reveal-hint">{text.tapToReveal}</span>
                      <span className="nb-recall-text">
                        <Inline text={line} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
        <p className="nb-mark">steelreed.com</p>
      </div>
    </article>
  );
}
