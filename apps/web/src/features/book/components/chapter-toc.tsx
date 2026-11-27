"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { BookChapter } from "@/features/book/server/book";
import { cn } from "@/lib/utils";
import { shortTitle } from "../format";

type Props = { chapters: BookChapter[]; currentId: string; title: string; tocHref: string; chapterHref: Record<string, string> };

// Mục lục cột trái (màn rộng): các chương khác dẫn sang trang của chúng, chương đang đọc bung ra chủ đề và từng bài.
// Bài đang đọc được tô và mục lục tự cuộn theo, để luôn biết mình ở đâu trong cuốn sách.
export function ChapterToc({ chapters, currentId, title, tocHref, chapterHref }: Props) {
  const [active, setActive] = useState<string>();
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible) setActive((visible.target as HTMLElement).dataset.bookPost);
      },
      { rootMargin: "-20% 0px -70% 0px" },
    );
    for (const section of document.querySelectorAll("[data-book-post]")) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    const link = active && box?.querySelector<HTMLElement>(`[data-toc-post="${CSS.escape(active)}"]`);
    if (!box || !link || !box.offsetParent) return;
    const top = link.offsetTop - box.offsetTop;
    if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTo({ top: top - box.clientHeight / 3 });
  }, [active]);

  return (
    <div ref={boxRef} className="scrollbar-clean sticky top-20 max-h-[calc(100vh-6.5rem)] overflow-x-hidden overflow-y-auto overscroll-contain pr-2 pb-4">
      <nav aria-label={title} className="text-sm">
        <Link href={tocHref} className="text-ui font-semibold text-foreground hover:text-primary">
          {title}
        </Link>
        <ol className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-0.5">
          {chapters.map((chapter) => {
            const isCurrent = chapter.id === currentId;
            return (
              <li key={chapter.id}>
                <Link
                  href={chapterHref[chapter.id]}
                  aria-current={isCurrent ? "page" : undefined}
                  title={chapter.title}
                  className={cn("flex gap-2 px-2 py-1.5 text-ui", isCurrent ? "bg-primary-light font-semibold text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}
                >
                  <span className="w-4 shrink-0 text-right tabular-nums">{chapter.number}</span>
                  <span className="min-w-0 truncate" title={chapter.title}>{chapter.title}</span>
                </Link>
                {isCurrent && (
                  <ol className="mt-1 mb-2 ml-[1.1rem] grid grid-cols-[minmax(0,1fr)] gap-1 border-l border-border pl-3">
                    {chapter.nodes.map((node) => (
                      <li key={node.id}>
                        <a href={`#${node.id}`} title={node.title} className="block truncate px-2 py-1 text-ui text-foreground hover:bg-item-hover">
                          {node.title}
                        </a>
                        <ol className="grid grid-cols-[minmax(0,1fr)]">
                          {node.posts.map((post) => (
                            <li key={post.slug}>
                              <a
                                href={`#post-${post.slug}`}
                                data-toc-post={post.slug}
                                title={post.title}
                                className={cn("block truncate py-1 pr-2 pl-4 text-ui leading-snug hover:text-foreground", active === post.slug ? "font-semibold text-primary" : "text-muted-foreground")}
                              >
                                {shortTitle(post.title)}
                              </a>
                            </li>
                          ))}
                        </ol>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

