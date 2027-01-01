import { Lock } from "lucide-react";
import Link from "next/link";
import { isTechArt, TechMark } from "@/features/interview/tech-logo";
import { TopicArt } from "@/features/interview/topic-art";
import { Art, Breakable, Inline } from "./art";
import { NotebookIcon, type CoverId } from "./notebook-cover";
import { SketchStar } from "./sketch";
import type { LocalBlock, LocalPage } from "./types";
import type { NotebookStrings } from "./strings";
import "./notebook.css";

// Khối chiếm cả hàng: khối `wide` trong dữ liệu, và khối lẻ đứng một mình trước một khối như vậy hay ở cuối trang (để hàng không trống nửa bên phải).
// Bản xem thử: khối khoá chỉ có tên và ba vạch, đứng cạnh khối mở thì trống gần cả thẻ, nên hai loại không chung hàng.
export function wideBlocks(blocks: LocalBlock[]): Set<string> {
  const wide = new Set<string>();
  let run: string[] = [];
  let isLockedRun = false;
  const close = () => {
    if (run.length % 2 === 1) wide.add(run[run.length - 1]);
    run = [];
  };
  for (const block of blocks) {
    if (Boolean(block.locked) !== isLockedRun) {
      close();
      isLockedRun = !isLockedRun;
    }
    if (!block.locked && block.wide) {
      close();
      wide.add(block.id);
    } else run.push(block.id);
  }
  close();
  return wide;
}

export function NotebookBlock({ block, text, isWide = false }: { block: LocalBlock; text: NotebookStrings; isWide?: boolean }) {
  const hook = !block.locked && block.hook && (
    <p className="nb-hook nb-hand">
      <SketchStar className="nb-hook-icon" />
      <span>
        <span className="sr-only">{text.hookLabel}: </span>
        <Inline text={block.hook} />
      </span>
    </p>
  );
  return (
    <li className="nb-block" data-nb-block={block.locked ? undefined : block.id} data-locked={block.locked ? "" : undefined} data-wide={isWide ? "" : undefined}>
      <h3 className="nb-block-head">
        <span className="nb-num nb-hand">{block.number}</span>
        <span className="nb-heading nb-hand"><Breakable text={block.title} /></span>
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
            <div>
              <p className="nb-key">
                <span>
                  <Inline text={block.key} />
                </span>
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
              {isWide && hook}
            </div>
            {block.art && (
              <div className="nb-art">
                <Art art={block.art} />
              </div>
            )}
            {!isWide && hook}
          </div>
        </>
      )}
    </li>
  );
}

// Một trang sổ: giấy ô ly, lề bên trái, chữ và hình màu mực của cuốn (data-nb-book). Dùng cho trang web (đọc, bản xem trước) và bản xuất ảnh (`isExport`: luôn sáng, rộng 1080px).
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
  const wide = wideBlocks(page.blocks);
  const hasFooter = page.questions.length > 0 || page.recall.length > 0;
  return (
    <article id={page.id} className="nb-sheet scroll-mt-20" data-nb-book={bookId} data-export={isExport ? "" : undefined} data-nb-sheet={page.id} aria-labelledby={`${page.id}-title`}>
      <div className="nb-spiral" aria-hidden />
      <div className="nb-body">
        <header className="nb-band">
          <div className="min-w-0">
            <p className="nb-band-book">
              {bookTitle}
              <span>{text.page(page.index + 1, pageCount)}</span>
            </p>
            <h2 id={`${page.id}-title`} className="nb-title nb-hand">
              {page.title}
            </h2>
          </div>
          {page.picture ? (
            <span className="nb-picture" data-logo={isTechArt(page.picture) || undefined}>
              {isTechArt(page.picture) ? <TechMark art={page.picture} /> : <TopicArt art={page.picture} />}
            </span>
          ) : (
            <NotebookIcon id={bookId as CoverId} className="nb-picture-cover" />
          )}
        </header>
        <ol className="nb-grid">
          {page.blocks.map((block) => (
            <NotebookBlock key={block.id} block={block} text={text} isWide={wide.has(block.id)} />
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
