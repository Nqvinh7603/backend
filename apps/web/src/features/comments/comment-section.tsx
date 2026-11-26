"use client";

import { MessageSquare } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { commentStrings } from "./strings";

// Phần nặng (markdown, form) chỉ tải khi người đọc cuộn gần tới, để trang bài vẫn tĩnh và nhẹ.
const CommentThread = lazy(() => import("./comment-thread"));

export const COMMENTS_ANCHOR = "comments";
// Mục "Quy tắc cộng đồng" ở /terms (id do rehype-slug sinh từ tiêu đề).
const RULES_HREF: Record<Locale, string> = { vi: "/terms/#quy-tắc-cộng-đồng", en: "/en/terms/#community-rules" };

// Khung bình luận cuối bài / cuối câu hỏi. Tiêu đề hiện ngay (HTML tĩnh); luồng tải khi vào gần khung nhìn hoặc mở bằng #comments.
export function CommentSection({ locale, target }: { locale: Locale; target: string }) {
  const text = commentStrings(locale);
  const ref = useRef<HTMLElement>(null);
  const [isVisible, setVisible] = useState(false);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (window.location.hash.startsWith(`#${COMMENTS_ANCHOR}`) || window.location.hash.startsWith("#comment-") || typeof IntersectionObserver === "undefined") {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "600px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} id={COMMENTS_ANCHOR} className="mt-14 scroll-mt-20 border-t border-border pt-8" aria-labelledby="comments-title">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="comments-title" className="text-[22px] leading-8 font-extrabold tracking-[-0.015em] text-foreground">
          {count === null ? text.title : text.count(count)}
        </h2>
        <a href={RULES_HREF[locale]} className="text-meta font-medium text-muted-foreground hover:text-primary">
          {text.rules}
        </a>
      </div>
      {isVisible ? (
        <Suspense fallback={<p className="py-6 text-ui text-muted-foreground">{text.loading}</p>}>
          <CommentThread locale={locale} target={target} onCount={setCount} />
        </Suspense>
      ) : (
        <p className="py-6 text-ui text-muted-foreground">{text.loading}</p>
      )}
    </section>
  );
}

// Số bình luận ở đầu bài / câu hỏi: một GET nhỏ (đọc một dòng đếm ở API), bấm thì nhảy xuống khung bình luận.
export function CommentCount({ locale, target, className }: { locale: Locale; target: string; className?: string }) {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    let isCancelled = false;
    api<{ count: number }>(`/comments/count?target=${encodeURIComponent(target)}`).then(
      (result) => !isCancelled && setCount(result.count),
      () => undefined,
    );
    return () => {
      isCancelled = true;
    };
  }, [target]);
  const text = commentStrings(locale);
  return (
    <a href={`#${COMMENTS_ANCHOR}`} className={className ?? "inline-flex h-9 items-center gap-1.5 px-2.5 text-meta font-medium text-muted-foreground tabular-nums transition-colors hover:bg-item-hover hover:text-foreground"} aria-label={text.count(count ?? 0)}>
      <MessageSquare className="size-4" />
      {count ?? "–"}
    </a>
  );
}
